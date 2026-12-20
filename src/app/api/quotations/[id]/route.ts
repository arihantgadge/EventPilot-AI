import { z } from "zod";
import { ApiError, intParam, ok, parseBody, withUser } from "@/lib/api";
import { get, run, tx } from "@/lib/db";
import { formatINR } from "@/lib/format";
import { polishCounteroffer } from "@/lib/ai/narrate";
import { simulateVendorResponse } from "@/lib/agents/negotiation";
import { getVendorForUser } from "@/lib/repo/catalog";
import { getEvent } from "@/lib/repo/events";
import { notify } from "@/lib/repo/notifications";
import type { Language } from "@/lib/types";

interface Quote { id: number; event_id: number; vendor_id: number | null; listing_id: number | null; vendor_name: string; amount: number; status: string; counter_amount: number | null; counter_message: string | null; final_amount: number | null; line_items: string }

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("polish"), draft: z.string().min(10).max(3000) }),
  z.object({ action: z.literal("counter"), amount: z.number().int().positive(), message: z.string().min(10).max(3000) }),
  z.object({ action: z.literal("accept") }),
  z.object({ action: z.literal("reject") }),
  z.object({ action: z.literal("vendor_accept") }),
  z.object({ action: z.literal("vendor_reject") }),
  z.object({ action: z.literal("vendor_counter"), amount: z.number().int().positive(), message: z.string().max(500).default("") }),
]);

/** When a deal closes, the saving flows into the cart line or the confirmed booking, so budgets update automatically. */
function applyDeal(q: Quote, finalAmount: number) {
  run("UPDATE quotations SET status = 'accepted', final_amount = ? WHERE id = ?", finalAmount, q.id);
  if (!q.listing_id) return;
  const ev = getEvent(q.event_id)!;
  const cart = get<{ id: number; quantity: number; days: number }>("SELECT id, quantity, days FROM cart_items WHERE user_id = ? AND event_id = ? AND listing_id = ?", ev.organizer_id, q.event_id, q.listing_id);
  if (cart) run("UPDATE cart_items SET unit_price = ? WHERE id = ?", Math.round(finalAmount / (cart.quantity * cart.days)), cart.id);
  const booked = get<{ id: number; quantity: number; days: number; line_total: number }>("SELECT id, quantity, days, line_total FROM order_items WHERE event_id = ? AND listing_id = ? AND status = 'confirmed'", q.event_id, q.listing_id);
  if (booked && booked.line_total > finalAmount) {
    run("UPDATE order_items SET unit_price = ?, line_total = ? WHERE id = ?", Math.round(finalAmount / (booked.quantity * booked.days)), finalAmount, booked.id);
    notify({ userId: ev.organizer_id, eventId: ev.id, type: "payment", title: `Refund of ${formatINR(booked.line_total - finalAmount)} from ${q.vendor_name}`, body: "The negotiated saving was refunded and added back to your contingency.", link: `/events/${ev.id}/budget` });
  }
}

export const POST = withUser<{ params: Promise<{ id: string }> }>(async (req, { params, user }) => {
  const id = intParam((await params).id);
  const q = get<Quote>("SELECT * FROM quotations WHERE id = ?", id);
  if (!q) throw new ApiError(404, "Quotation not found.");
  const ev = getEvent(q.event_id)!;
  const body = await parseBody(req, Body);
  const isOrganizer = ev.organizer_id === user.id;
  const vendor = user.role === "vendor" ? getVendorForUser(user.id) : null;
  const isVendor = !!vendor && vendor.id === q.vendor_id;

  if (body.action.startsWith("vendor_")) {
    if (!isVendor) throw new ApiError(403, "Only the quoting vendor can respond.");
    if (q.status !== "countered") throw new ApiError(409, "There is no open counteroffer to respond to.");
    return ok(tx(() => {
      if (body.action === "vendor_accept") {
        applyDeal(q, q.counter_amount!);
        notify({ userId: ev.organizer_id, eventId: ev.id, type: "counteroffer", title: `${q.vendor_name} accepted ${formatINR(q.counter_amount!)}`, body: `Saving ${formatINR(q.amount - q.counter_amount!)} on ${ev.title}.`, link: `/events/${ev.id}/quotations` });
        return { status: "accepted" };
      }
      if (body.action === "vendor_reject") {
        run("UPDATE quotations SET status = 'rejected', vendor_reply = 'The vendor declined the counteroffer and kept the original price.' WHERE id = ?", q.id);
        notify({ userId: ev.organizer_id, eventId: ev.id, type: "counteroffer", title: `${q.vendor_name} declined your counteroffer`, body: `The original quote of ${formatINR(q.amount)} stands.`, link: `/events/${ev.id}/quotations` });
        return { status: "rejected" };
      }
      const b = body as { amount: number; message: string };
      run("UPDATE quotations SET status = 'vendor_countered', counter_amount = ?, vendor_reply = ? WHERE id = ?", b.amount, b.message || `We can offer ${formatINR(b.amount)}.`, q.id);
      notify({ userId: ev.organizer_id, eventId: ev.id, type: "counteroffer", title: `${q.vendor_name} countered at ${formatINR(b.amount)}`, body: b.message || "Review and accept or decline.", link: `/events/${ev.id}/quotations` });
      return { status: "vendor_countered" };
    }));
  }

  if (!isOrganizer) throw new ApiError(403, "You do not have access to this quotation.");
  switch (body.action) {
    case "polish":
      return ok(await polishCounteroffer(body.draft, { vendorName: q.vendor_name, language: (user.language as Language) ?? "en" }));
    case "counter": {
      if (body.amount >= q.amount) throw new ApiError(400, "A counteroffer must be lower than the quoted amount.");
      const vendorUser = q.vendor_id ? get<{ user_id: number | null }>("SELECT user_id FROM vendors WHERE id = ?", q.vendor_id)?.user_id : null;
      if (vendorUser) {
        run("UPDATE quotations SET status = 'countered', counter_amount = ?, counter_message = ? WHERE id = ?", body.amount, body.message, q.id);
        notify({ userId: vendorUser, type: "counteroffer", title: `Counteroffer from ${ev.title}`, body: `${formatINR(body.amount)} instead of ${formatINR(q.amount)}. Respond from your dashboard.`, link: "/vendor#quotes" });
        return ok({ status: "countered", waitingForVendor: true });
      }
      // Fictional vendors without an account answer through the demonstration negotiation model.
      const reply = q.vendor_id ? simulateVendorResponse(q.vendor_id, q.amount, body.amount) : { decision: body.amount >= q.amount * 0.9 ? "accepted" as const : "countered" as const, amount: body.amount >= q.amount * 0.9 ? body.amount : Math.round(q.amount * 0.9), message: "We reviewed your request." };
      return ok(tx(() => {
        run("UPDATE quotations SET counter_message = ?, vendor_reply = ? WHERE id = ?", body.message, reply.message, q.id);
        if (reply.decision === "accepted") { applyDeal({ ...q, counter_amount: body.amount }, reply.amount); return { status: "accepted", amount: reply.amount, reply: reply.message, simulated: true }; }
        run("UPDATE quotations SET status = 'vendor_countered', counter_amount = ? WHERE id = ?", reply.amount, q.id);
        return { status: "vendor_countered", amount: reply.amount, reply: reply.message, simulated: true };
      }));
    }
    case "accept": {
      const amount = q.status === "vendor_countered" && q.counter_amount ? q.counter_amount : q.amount;
      tx(() => applyDeal(q, amount));
      return ok({ status: "accepted", amount });
    }
    case "reject":
      run("UPDATE quotations SET status = 'rejected' WHERE id = ?", q.id);
      return ok({ status: "rejected" });
  }
  throw new ApiError(400, "Unknown action.");
});
