import { formatDateLong, formatINR, unitLabel } from "../format";
import { getListing, getVendor, marketStats, type Listing } from "../repo/catalog";
import type { EventRequirements, NegotiationOpportunity, PlanPackage } from "../types";
import type { AgentContext } from "./context";
import { dietMatches, mealTypeFor } from "./catering";

function roundPrice(p: number): number {
  if (p < 1000) return Math.round(p);
  return Math.round(p / 50) * 50;
}

function comparable(listing: Listing, req: EventRequirements) {
  return (l: Listing) => {
    if (l.category !== listing.category || l.unit !== listing.unit) return false;
    switch (listing.category) {
      case "catering": {
        const a = l.attributes as { diet?: string[]; pure_veg?: boolean; meal?: string };
        return dietMatches(req.dietary, a) && (a.meal ?? "full_meal") === mealTypeFor(req);
      }
      case "venue":
        return (l.capacity_max ?? 0) >= req.guestCount;
      case "sound":
      case "lighting":
      case "av":
      case "furniture":
        return l.attributes.kind === listing.attributes.kind;
      default:
        return true;
    }
  };
}

export function draftCounteroffer(o: { vendorName: string; title: string; currentPrice: number; targetPrice: number; unit: string; quantity: number; marketMedian: number; reason: string }, req: Pick<EventRequirements, "title" | "date" | "guestCount">, organiser = "the organising team"): string {
  const saving = (o.currentPrice - o.targetPrice) * o.quantity;
  return [
    `Dear ${o.vendorName} team,`,
    "",
    `Thank you for your quotation for ${o.title} for our ${req.title} on ${formatDateLong(req.date)} (${req.guestCount} guests).`,
    `We would like to confirm with you. Comparable ${o.unit === "plate" ? "menus" : "options"} in the city are listed at a median of ${formatINR(o.marketMedian)} ${unitLabel(o.unit)}, and ${o.reason.charAt(0).toLowerCase()}${o.reason.slice(1)}.`,
    `Could you offer ${formatINR(o.targetPrice)} ${unitLabel(o.unit)} instead of ${formatINR(o.currentPrice)}${o.quantity > 1 ? ` for ${o.quantity} ${o.unit === "plate" ? "plates" : "units"}` : ""}? That is ${formatINR(saving)} on the order, and we can confirm the booking with an advance today.`,
    "",
    "Warm regards,",
    organiser,
  ].join("\n");
}

/** Finds price points above the comparable market and proposes data backed targets. */
export function findOpportunities(pkg: PlanPackage, req: EventRequirements): NegotiationOpportunity[] {
  const out: NegotiationOpportunity[] = [];
  for (const item of pkg.items) {
    const main = [...item.components].sort((a, b) => b.lineTotal - a.lineTotal)[0];
    const listing = main ? getListing(main.listingId) : null;
    if (!listing) continue;
    const stats = marketStats(listing.category, req.city, listing.unit, comparable(listing, req));
    if (!stats) continue;
    let target: number;
    let reason: string;
    if (listing.price > stats.median) {
      target = Math.max(stats.median, roundPrice(listing.price * 0.88));
      reason = `This quote is ${Math.round(((listing.price - stats.median) / stats.median) * 100)}% above the median of ${stats.count} comparable listings`;
    } else if (main.quantity >= 100) {
      target = roundPrice(listing.price * 0.95);
      reason = `A volume of ${main.quantity} ${listing.unit === "plate" ? "plates" : "units"} usually earns about 5% off`;
    } else if (main.lineTotal >= 8000) {
      target = roundPrice(listing.price * 0.95);
      reason = "A confirmed booking with an advance usually earns about 5% off";
    } else continue;
    if (target >= listing.price) continue;
    const saving = (listing.price - target) * main.quantity * main.days;
    if (saving < 200) continue;
    const base = {
      vendorName: listing.vendor_name, title: listing.title, currentPrice: listing.price, targetPrice: target, unit: listing.unit,
      quantity: main.quantity, marketMedian: stats.median, reason,
    };
    out.push({
      category: item.category,
      vendorId: listing.vendor_id,
      vendorName: listing.vendor_name,
      listingId: listing.id,
      currentPrice: listing.price,
      unit: listing.unit,
      marketMedian: stats.median,
      marketLow: stats.low,
      targetPrice: target,
      quantity: main.quantity,
      potentialSaving: saving,
      reason,
      draft: draftCounteroffer(base, req),
    });
  }
  return out.sort((a, b) => b.potentialSaving - a.potentialSaving);
}

/**
 * Simulated vendor response for demonstration mode. Each fictional vendor has a hidden
 * flexibility percentage; offers at or above its floor are accepted, otherwise it counters at the floor.
 */
export function simulateVendorResponse(vendorId: number, quotedTotal: number, offeredTotal: number): { decision: "accepted" | "countered"; amount: number; message: string } {
  const vendor = getVendor(vendorId);
  const flex = vendor?.negotiation_flex ?? 0.08;
  const floor = Math.ceil((quotedTotal * (1 - flex)) / 10) * 10;
  if (offeredTotal >= floor) {
    return { decision: "accepted", amount: offeredTotal, message: `We can do ${formatINR(offeredTotal)}. Please share the advance to block the date.` };
  }
  return { decision: "countered", amount: floor, message: `Our best price is ${formatINR(floor)}, which already includes setup and staff. We can hold it for 48 hours.` };
}

export async function runNegotiationAgent(pkg: PlanPackage | undefined, req: EventRequirements, ctx: AgentContext): Promise<NegotiationOpportunity[]> {
  ctx.log("negotiation", "start", "Benchmarking recommended quotes against comparable market listings");
  await ctx.pause();
  if (!pkg) {
    ctx.log("negotiation", "warning", "No package to negotiate");
    return [];
  }
  for (const item of pkg.items) {
    ctx.log("negotiation", "tool", `get_market_rates(${item.category}, ${req.city})`, { category: item.category });
  }
  const opps = findOpportunities(pkg, req);
  const total = opps.reduce((s, o) => s + o.potentialSaving, 0);
  ctx.log("negotiation", "result", opps.length ? `Found ${opps.length} counteroffer opportunities worth up to ${formatINR(total)}` : "All recommended quotes are at or below market median", {
    opportunities: opps.map((o) => ({ vendor: o.vendorName, current: o.currentPrice, target: o.targetPrice, saving: o.potentialSaving })),
  });
  ctx.memory.set("negotiation.potential_saving", total, "negotiation");
  return opps;
}
