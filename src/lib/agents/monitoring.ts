import { all, get, json, run, tx } from "../db";
import { formatINR } from "../format";
import { checkAvailability, getListing, getVendor } from "../repo/catalog";
import {
  committedSpend, eventBookings, eventRequirements, getEvent, latestVersion, type BookingRow,
} from "../repo/events";
import { notify } from "../repo/notifications";
import type { Category, EventRequirements, MonitoringCheck, Plan, PlanOption, PlanPackage } from "../types";
import { CATEGORY_LABELS } from "../types";
import type { AgentContext } from "./context";
import { runCateringAgent } from "./catering";
import { runDecorationAgent } from "./decoration";
import { buildBundles, RENTAL_CATEGORIES } from "./rental";
import { runVenueAgent } from "./venue";

/** Checks run while a plan is generated, before anything is booked. */
export function preflightChecks(req: EventRequirements, pkg: PlanPackage | undefined, previous: Plan | null): MonitoringCheck[] {
  const checks: MonitoringCheck[] = [];
  if (!pkg) return [{ check: "Package", status: "issue", detail: "No feasible package to monitor yet." }];

  const unavailable = pkg.items.flatMap((i) => i.components).filter((c) => {
    const l = getListing(c.listingId);
    return !l || !checkAvailability(l, req.date, c.quantity).available;
  });
  checks.push(unavailable.length
    ? { check: "Availability", status: "issue", detail: `${unavailable.map((c) => c.title).join(", ")} became unavailable.` }
    : { check: "Availability", status: "ok", detail: `All ${pkg.items.length} vendors are free on ${req.date}.` });

  const lowStock: string[] = [];
  for (const c of pkg.items.flatMap((i) => i.components)) {
    const l = getListing(c.listingId);
    if (!l || l.stock == null || l.kind === "venue") continue;
    const avail = checkAvailability(l, req.date, c.quantity);
    if (avail.remaining != null && avail.remaining - c.quantity <= 1) lowStock.push(`${l.title} (${avail.remaining} left)`);
  }
  checks.push(lowStock.length
    ? { check: "Inventory", status: "warning", detail: `Low stock on your date: ${lowStock.join(", ")}. Book soon.` }
    : { check: "Inventory", status: "ok", detail: "Rental stock has a comfortable buffer." });

  const risky = pkg.items.filter((i) => (getVendor(i.vendorId)?.reliability ?? 1) < 0.93);
  checks.push(risky.length
    ? { check: "Vendor reliability", status: "warning", detail: `${risky.map((r) => r.vendorName).join(", ")} ha${risky.length > 1 ? "ve" : "s"} below 93% on time delivery. A backup is ready.` }
    : { check: "Vendor reliability", status: "ok", detail: "Every selected vendor delivers on time at least 93% of the time." });

  const month = Number(req.date.slice(5, 7));
  const venue = pkg.items.find((i) => i.category === "venue");
  const venueListing = venue ? getListing(venue.components[0].listingId) : null;
  if (venueListing && venueListing.attributes.indoor === false && month >= 6 && month <= 9) {
    checks.push({ check: "Weather", status: "warning", detail: "Monsoon months: keep a covered backup or waterproof canopy for the open venue." });
  }

  if (previous) {
    const prevPrices = new Map(previous.packages.flatMap((p) => p.items.flatMap((i) => i.components)).map((c) => [c.listingId, c.unitPrice]));
    const changes = pkg.items.flatMap((i) => i.components).filter((c) => prevPrices.has(c.listingId) && prevPrices.get(c.listingId) !== c.unitPrice);
    checks.push(changes.length
      ? { check: "Price changes", status: "warning", detail: changes.map((c) => `${c.title}: ${formatINR(prevPrices.get(c.listingId)!)} → ${formatINR(c.unitPrice)}`).join("; ") }
      : { check: "Price changes", status: "ok", detail: "No vendor prices changed since the previous version." });
  }
  return checks;
}

export function contingencyPlans(pkg: PlanPackage | undefined, candidates: Plan["candidates"]): Plan["contingencyPlans"] {
  if (!pkg) return [];
  return pkg.items.flatMap((item) => {
    const backup = (candidates[item.category] ?? []).find((o) => o.vendorId !== item.vendorId);
    return backup ? [{ category: item.category, primary: item.vendorName, backup: backup.vendorName, backupCost: backup.cost, costDelta: backup.cost - item.cost }] : [];
  });
}

async function alternativesFor(category: Category, req: EventRequirements, ctx: AgentContext): Promise<PlanOption[]> {
  switch (category) {
    case "catering": return (await runCateringAgent(req, ctx)).options;
    case "venue": return (await runVenueAgent(req, ctx)).options;
    case "decoration": return (await runDecorationAgent(req, ctx)).options;
    default:
      return RENTAL_CATEGORIES.includes(category) ? buildBundles(category, req, ctx.eventId ?? undefined).options : [];
  }
}

export interface ReplacementProposal {
  cancelledVendorId: number;
  cancelledVendor: string;
  category: Category;
  cancelledItemIds: number[];
  oldCost: number;
  replacement: PlanOption;
  alternatives: { vendorName: string; cost: number; quality: number }[];
  newCost: number;
  delta: number;
  budget: number;
  otherCommitted: number;
  newTotal: number;
  contingencyLeft: number;
  withinBudget: boolean;
  explanation: string;
}

/** Asks the relevant sourcing agent for alternatives and picks the best one the remaining budget allows. */
export async function proposeReplacement(eventId: number, cancelled: BookingRow[], ctx: AgentContext): Promise<ReplacementProposal | null> {
  const ev = getEvent(eventId)!;
  const req = eventRequirements(ev);
  const category = cancelled[0].category as Category;
  const vendorId = cancelled[0].vendor_id;
  const oldCost = cancelled.reduce((s, b) => s + b.line_total, 0);
  ctx.log("monitoring", "tool", `Requesting ${CATEGORY_LABELS[category]} alternatives for ${req.date}`, { category });
  const options = (await alternativesFor(category, req, ctx)).filter((o) => o.vendorId !== vendorId);
  if (options.length === 0) return null;

  const otherCommitted = committedSpend(eventId);
  const cap = req.budget - otherCommitted;
  const affordable = options.filter((o) => o.cost <= cap).sort((a, b) => b.quality - a.quality || a.cost - b.cost);
  const replacement = affordable[0] ?? [...options].sort((a, b) => a.cost - b.cost)[0];
  const newTotal = otherCommitted + replacement.cost;
  const delta = replacement.cost - oldCost;
  const contingencyLeft = req.budget - newTotal;
  const withinBudget = newTotal <= req.budget;
  const perUnit = replacement.components[0];
  const explanation = [
    `${cancelled[0].vendor_name} cancelled the ${CATEGORY_LABELS[category].toLowerCase()} booking worth ${formatINR(oldCost)}.`,
    `${replacement.vendorName} is available on ${req.date} and is the highest rated option the remaining budget allows: ${perUnit.quantity} × ${formatINR(perUnit.unitPrice)} = ${formatINR(replacement.cost)}.`,
    delta === 0 ? "The cost is unchanged." : delta > 0 ? `This costs ${formatINR(delta)} more than the original booking and is covered by your contingency.` : `This saves ${formatINR(-delta)} compared with the original booking.`,
    `Committed spend becomes ${formatINR(newTotal)} of your ${formatINR(req.budget)} budget, leaving ${formatINR(contingencyLeft)}${withinBudget ? "" : " (over budget)"}.`,
  ].join(" ");
  return {
    cancelledVendorId: vendorId,
    cancelledVendor: cancelled[0].vendor_name,
    category,
    cancelledItemIds: cancelled.map((c) => c.id),
    oldCost,
    replacement,
    alternatives: options.filter((o) => o.vendorId !== replacement.vendorId).slice(0, 3).map((o) => ({ vendorName: o.vendorName, cost: o.cost, quality: o.quality })),
    newCost: replacement.cost,
    delta,
    budget: req.budget,
    otherCommitted,
    newTotal,
    contingencyLeft,
    withinBudget,
    explanation,
  };
}

export interface ScanResult {
  checks: MonitoringCheck[];
  approvalsCreated: number[];
}

/** Live monitoring of a booked event: cancellations, stock, price changes and vendor blackouts. */
export async function runMonitoringScan(eventId: number, ctx: AgentContext): Promise<ScanResult> {
  const ev = getEvent(eventId);
  if (!ev) throw new Error("Event not found");
  const req = eventRequirements(ev);
  ctx.log("monitoring", "start", `Scanning ${ev.title} for cancellations, stock and price changes`);
  await ctx.pause();
  const bookings = eventBookings(eventId);
  const checks: MonitoringCheck[] = [];
  const approvalsCreated: number[] = [];

  // 1. Vendor cancellations without a decision yet
  const handled = new Set(
    all<{ payload: string }>("SELECT payload FROM approvals WHERE event_id = ? AND type = 'replacement'", eventId)
      .flatMap((a) => json<{ cancelledItemIds?: number[] }>(a.payload, {}).cancelledItemIds ?? []),
  );
  const cancelled = bookings.filter((b) => b.status === "cancelled_by_vendor" && !handled.has(b.id));
  const byVendor = new Map<number, BookingRow[]>();
  for (const b of cancelled) byVendor.set(b.vendor_id, [...(byVendor.get(b.vendor_id) ?? []), b]);
  for (const [, items] of byVendor) {
    ctx.log("monitoring", "warning", `${items[0].vendor_name} cancelled ${items.length} booked item(s): ${items[0].cancel_reason ?? "no reason given"}`, { items: items.map((i) => i.title) });
    await ctx.pause();
    const proposal = await proposeReplacement(eventId, items, ctx);
    if (!proposal) {
      checks.push({ check: "Cancellation", status: "issue", detail: `${items[0].vendor_name} cancelled and no alternative is available on ${req.date}.` });
      continue;
    }
    const approvalId = tx(() => {
      const id = run("INSERT INTO approvals (event_id, type, title, payload) VALUES (?, 'replacement', ?, ?)", eventId,
        `Replace ${proposal.cancelledVendor} with ${proposal.replacement.vendorName}`, JSON.stringify(proposal)).lastId;
      notify({ userId: ev.organizer_id, eventId, type: "approval_required", title: `Approval needed: replace ${proposal.cancelledVendor}`, body: proposal.explanation, link: `/events/${eventId}#approvals` });
      return id;
    });
    approvalsCreated.push(approvalId);
    ctx.log("monitoring", "result", `Proposed ${proposal.replacement.vendorName} at ${formatINR(proposal.newCost)} (${proposal.delta >= 0 ? "+" : "−"}${formatINR(Math.abs(proposal.delta))}). Waiting for organizer approval.`, proposal);
    checks.push({ check: "Cancellation", status: "issue", detail: proposal.explanation });
  }
  if (byVendor.size === 0) checks.push({ check: "Cancellations", status: "ok", detail: "No vendor has cancelled." });

  // 2. Stock and blackout checks on confirmed bookings
  const confirmed = bookings.filter((b) => b.status === "confirmed");
  const stockIssues: string[] = [];
  const blackouts: string[] = [];
  const priceChanges: string[] = [];
  for (const b of confirmed) {
    const l = getListing(b.listing_id);
    if (!l) continue;
    if (l.stock != null && l.kind !== "venue") {
      const reserved = get<{ q: number | null }>("SELECT SUM(quantity) AS q FROM order_items WHERE listing_id = ? AND date = ? AND status = 'confirmed'", l.id, b.date)?.q ?? 0;
      if (reserved > l.stock) stockIssues.push(`${l.title}: ${reserved} booked across events but only ${l.stock} in stock`);
    }
    const blk = get<{ reason: string }>("SELECT reason FROM blackout_dates WHERE vendor_id = ? AND (listing_id IS NULL OR listing_id = ?) AND date = ?", b.vendor_id, b.listing_id, b.date);
    if (blk) blackouts.push(`${b.vendor_name} marked ${b.date} unavailable (${blk.reason})`);
    if (l.price !== b.unit_price) priceChanges.push(`${l.title}: list price now ${formatINR(l.price)}, your booking is locked at ${formatINR(b.unit_price)}`);
  }
  checks.push(stockIssues.length ? { check: "Inventory", status: "issue", detail: stockIssues.join("; ") } : { check: "Inventory", status: "ok", detail: confirmed.length ? "All rental stock is covered." : "Nothing booked yet." });
  checks.push(blackouts.length ? { check: "Vendor availability", status: "warning", detail: blackouts.join("; ") } : { check: "Vendor availability", status: "ok", detail: "Booked vendors still show your date as reserved." });

  // 3. Price drift on planned but unbooked items
  const version = latestVersion(eventId);
  if (version && confirmed.length === 0) {
    const pkg = version.plan.packages.find((p) => p.tier === (ev.selected_tier ?? version.plan.recommendedTier));
    for (const c of pkg?.items.flatMap((i) => i.components) ?? []) {
      const l = getListing(c.listingId);
      if (l && l.price !== c.unitPrice) priceChanges.push(`${c.title}: ${formatINR(c.unitPrice)} → ${formatINR(l.price)} (${formatINR((l.price - c.unitPrice) * c.quantity * c.days)} impact)`);
    }
  }
  checks.push(priceChanges.length ? { check: "Price changes", status: "warning", detail: priceChanges.join("; ") } : { check: "Price changes", status: "ok", detail: "No price changes on your vendors." });

  ctx.log("monitoring", "done", `Scan complete: ${checks.filter((c) => c.status !== "ok").length} item(s) need attention`, { checks });
  return { checks, approvalsCreated };
}
