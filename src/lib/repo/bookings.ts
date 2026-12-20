import crypto from "node:crypto";
import { all, get, json, run, tx } from "../db";
import { ApiError } from "../errors";
import { formatINR } from "../format";
import { getListing } from "./catalog";
import { cartLines, cartTotals, validateCart } from "./cart";
import { eventRequirements, getEvent, latestVersion, saveVersion, setEventStatus } from "./events";
import { notify } from "./notifications";
import type { ReplacementProposal } from "../agents/monitoring";
import { buildSchedule } from "../agents/scheduling";
import type { Plan } from "../types";

export type PaymentMethod = "upi" | "card" | "netbanking";

/**
 * Simulated payment gateway for demonstration mode.
 * Card numbers ending in 0002 and the UPI id fail@upi are declined so the failure path can be shown.
 */
export function simulatePayment(method: PaymentMethod, details: { upiId?: string; cardLast4?: string; bank?: string }, amount: number) {
  if (amount <= 0) return { ok: false as const, reason: "Nothing to pay." };
  if (method === "upi" && (!details.upiId || !/^[\w.-]{2,}@[a-z]{2,}$/i.test(details.upiId))) return { ok: false as const, reason: "Enter a valid UPI id such as name@okhdfc." };
  if (method === "upi" && details.upiId?.toLowerCase() === "fail@upi") return { ok: false as const, reason: "The UPI request was declined by the payer's bank. Try another UPI id." };
  if (method === "card" && (!details.cardLast4 || !/^\d{4}$/.test(details.cardLast4))) return { ok: false as const, reason: "Enter a valid card number." };
  if (method === "card" && details.cardLast4 === "0002") return { ok: false as const, reason: "Card declined: insufficient funds. Try another card." };
  if (method === "netbanking" && !details.bank) return { ok: false as const, reason: "Choose your bank." };
  return { ok: true as const, ref: `DEMO-${method.toUpperCase()}-${crypto.randomBytes(4).toString("hex").toUpperCase()}` };
}

export function checkout(userId: number, input: { method: PaymentMethod; upiId?: string; cardLast4?: string; bank?: string; contactName: string; contactPhone: string }) {
  const lines = cartLines(userId);
  if (lines.length === 0) throw new ApiError(400, "Your cart is empty.");
  const issues = validateCart(userId);
  if (issues.length) throw new ApiError(409, `${issues[0].title}: ${issues[0].reason}`, issues);
  const totals = cartTotals(lines);
  const payment = simulatePayment(input.method, input, totals.payableNow);
  if (!payment.ok) throw new ApiError(402, payment.reason);

  const byEvent = new Map<number, typeof lines>();
  for (const l of lines) byEvent.set(l.event_id!, [...(byEvent.get(l.event_id!) ?? []), l]);

  return tx(() => {
    const orderIds: number[] = [];
    for (const [eventId, eventLines] of byEvent) {
      const t = cartTotals(eventLines);
      const orderId = run(
        `INSERT INTO orders (user_id, event_id, subtotal, platform_fee, deposit_total, total, payment_method, payment_ref, contact_name, contact_phone)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        userId, eventId, t.subtotal, t.platformFee, t.deposits, t.total, input.method, payment.ref, input.contactName, input.contactPhone,
      ).lastId;
      orderIds.push(orderId);
      const ev = getEvent(eventId)!;
      const vendorsNotified = new Set<number>();
      for (const l of eventLines) {
        run(
          `INSERT INTO order_items (order_id, event_id, listing_id, vendor_id, category, title, quantity, days, unit_price, line_total, deposit, date)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          orderId, eventId, l.listing_id, l.vendor_id, l.category, l.title, l.quantity, l.days, l.unit_price, l.unit_price * l.quantity * l.days, l.deposit * l.quantity, ev.date,
        );
        const vendorUser = get<{ user_id: number | null }>("SELECT user_id FROM vendors WHERE id = ?", l.vendor_id)?.user_id;
        if (vendorUser && !vendorsNotified.has(vendorUser)) {
          vendorsNotified.add(vendorUser);
          notify({ userId: vendorUser, eventId: null, type: "new_booking", title: `New booking for ${ev.date}`, body: `${ev.title}: ${eventLines.filter((x) => x.vendor_id === l.vendor_id).map((x) => `${x.quantity} × ${x.title}`).join(", ")}.`, link: "/vendor" });
        }
      }
      setEventStatus(eventId, "booked");
      notify({ userId, eventId, type: "booking_confirmed", title: `Booked ${eventLines.length} items for ${ev.title}`, body: `Paid ${formatINR(t.total + t.deposits)} (${payment.ref}), including refundable deposits of ${formatINR(t.deposits)}.`, link: `/events/${eventId}` });
    }
    run("DELETE FROM cart_items WHERE user_id = ?", userId);
    return { orderIds, paymentRef: payment.ref, paid: totals.payableNow };
  });
}

/** A vendor cancels its confirmed items for an event (from the vendor dashboard or the demo control). */
export function vendorCancel(vendorId: number, eventId: number, reason: string) {
  return tx(() => {
    const items = all<{ id: number; title: string; date: string }>("SELECT id, title, date FROM order_items WHERE vendor_id = ? AND event_id = ? AND status = 'confirmed'", vendorId, eventId);
    if (items.length === 0) throw new ApiError(404, "No confirmed booking from this vendor for the event.");
    for (const i of items) run("UPDATE order_items SET status = 'cancelled_by_vendor', cancel_reason = ? WHERE id = ?", reason, i.id);
    run("INSERT INTO blackout_dates (vendor_id, date, reason) VALUES (?, ?, ?)", vendorId, items[0].date, reason);
    const ev = getEvent(eventId)!;
    const vendor = get<{ name: string }>("SELECT name FROM vendors WHERE id = ?", vendorId)!;
    notify({ userId: ev.organizer_id, eventId, type: "vendor_cancelled", title: `${vendor.name} cancelled your booking`, body: `${items.map((i) => i.title).join(", ")} for ${ev.title}. Reason: ${reason}. The Monitoring Agent is finding a replacement.`, link: `/events/${eventId}` });
    return { cancelled: items.length, vendor: vendor.name };
  });
}

/** Organizer decision on a replacement proposal. Approval books the replacement and records a new plan version. */
export function decideApproval(approvalId: number, userId: number, decision: "approve" | "reject") {
  const approval = get<{ id: number; event_id: number; type: string; payload: string; status: string }>("SELECT * FROM approvals WHERE id = ?", approvalId);
  if (!approval) throw new ApiError(404, "Approval not found.");
  const ev = getEvent(approval.event_id)!;
  if (ev.organizer_id !== userId) throw new ApiError(403, "Only the organizer can decide this.");
  if (approval.status !== "pending") throw new ApiError(409, `This request was already ${approval.status}.`);
  const p = json<ReplacementProposal>(approval.payload, {} as ReplacementProposal);

  if (decision === "reject") {
    run("UPDATE approvals SET status = 'rejected', decided_at = datetime('now') WHERE id = ?", approvalId);
    notify({ userId, eventId: ev.id, type: "system", title: "Replacement declined", body: `You declined ${p.replacement.vendorName}. Pick another ${p.category} vendor from the marketplace when ready.`, link: `/marketplace?category=${p.category}` });
    return { status: "rejected" as const };
  }

  return tx(() => {
    for (const c of p.replacement.components) {
      const l = getListing(c.listingId);
      if (!l) throw new ApiError(409, "Replacement listing no longer exists.");
    }
    const ref = `DEMO-REPL-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const orderId = run(
      `INSERT INTO orders (user_id, event_id, subtotal, platform_fee, deposit_total, total, payment_method, payment_ref, status)
       VALUES (?, ?, ?, 0, ?, ?, 'upi', ?, 'paid')`,
      userId, ev.id, p.newCost, p.replacement.deposit, p.newCost, ref,
    ).lastId;
    let firstNew = 0;
    for (const c of p.replacement.components) {
      const id = run(
        `INSERT INTO order_items (order_id, event_id, listing_id, vendor_id, category, title, quantity, days, unit_price, line_total, deposit, date)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        orderId, ev.id, c.listingId, p.replacement.vendorId, p.category, c.title, c.quantity, c.days, c.unitPrice, c.lineTotal, c.deposit, ev.date,
      ).lastId;
      firstNew ||= id;
    }
    for (const id of p.cancelledItemIds) run("UPDATE order_items SET status = 'replaced', replaced_by = ? WHERE id = ?", firstNew, id);
    const oldOrders = all<{ order_id: number }>(`SELECT DISTINCT order_id FROM order_items WHERE id IN (${p.cancelledItemIds.map(() => "?").join(",")})`, ...p.cancelledItemIds);
    for (const o of oldOrders) run("UPDATE orders SET status = 'partially_refunded' WHERE id = ?", o.order_id);
    run("UPDATE approvals SET status = 'approved', decided_at = datetime('now') WHERE id = ?", approvalId);

    // Record the change as a new plan version so history shows before and after.
    const v = latestVersion(ev.id);
    if (v) {
      const plan: Plan = JSON.parse(JSON.stringify(v.plan));
      const tier = ev.selected_tier ?? plan.recommendedTier;
      const pkg = plan.packages.find((x) => x.tier === tier);
      if (pkg) {
        pkg.items = pkg.items.map((i) => (i.category === p.category ? p.replacement : i));
        pkg.total = pkg.items.reduce((s, i) => s + i.cost, 0);
        pkg.headroom = ev.budget - pkg.total;
        pkg.withinBudget = pkg.total <= plan.netBudget;
        pkg.overBy = Math.max(0, pkg.total - ev.budget);
        plan.schedule = buildSchedule(eventRequirements(ev), pkg);
      }
      plan.generatedAt = new Date().toISOString();
      plan.summary = `${p.cancelledVendor} cancelled and was replaced by ${p.replacement.vendorName} after your approval. ${p.explanation}`;
      saveVersion(ev.id, plan, `Replaced ${p.cancelledVendor} with ${p.replacement.vendorName} (${p.delta >= 0 ? "+" : "−"}${formatINR(Math.abs(p.delta))})`, "replacement");
      run("DELETE FROM schedule_tasks WHERE event_id = ?", ev.id);
      for (const t of plan.schedule.tasks) {
        run("INSERT INTO schedule_tasks (event_id, title, phase, starts_at, ends_at, owner, vendor_id, conflict) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", ev.id, t.title, t.phase, t.startsAt, t.endsAt, t.owner, t.vendorId, t.conflict);
      }
    }
    const vendorUser = get<{ user_id: number | null }>("SELECT user_id FROM vendors WHERE id = ?", p.replacement.vendorId)?.user_id;
    if (vendorUser) notify({ userId: vendorUser, type: "new_booking", title: `New booking for ${ev.date}`, body: `${ev.title}: ${p.replacement.components.map((c) => `${c.quantity} × ${c.title}`).join(", ")}.`, link: "/vendor" });
    notify({ userId, eventId: ev.id, type: "replacement_confirmed", title: `${p.replacement.vendorName} confirmed`, body: `Replacement booked for ${formatINR(p.newCost)} (${ref}). Refund of ${formatINR(p.oldCost)} from ${p.cancelledVendor} initiated.`, link: `/events/${ev.id}` });
    return { status: "approved" as const, paymentRef: ref };
  });
}
