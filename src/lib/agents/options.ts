import type { Listing } from "../repo/catalog";
import type { PlanComponent, PlanOption, Category } from "../types";
import { qualityScore, round } from "./scoring";

export function component(listing: Listing, quantity: number, days = 1): PlanComponent {
  const qty = Math.max(quantity, listing.min_qty || 1);
  return {
    listingId: listing.id,
    title: listing.title,
    quantity: qty,
    unit: listing.unit,
    unitPrice: listing.price,
    days,
    lineTotal: listing.price * qty * days,
    deposit: listing.deposit * qty,
  };
}

export function makeOption(input: {
  category: Category;
  lead: Listing;
  components: PlanComponent[];
  fit: number;
  title?: string;
  rationale: string;
  facts: string[];
}): PlanOption {
  const cost = input.components.reduce((s, c) => s + c.lineTotal, 0);
  const deposit = input.components.reduce((s, c) => s + c.deposit, 0);
  return {
    category: input.category,
    vendorId: input.lead.vendor_id,
    vendorName: input.lead.vendor_name,
    vendorSlug: input.lead.vendor_slug,
    vendorRating: input.lead.vendor_rating,
    title: input.title ?? input.lead.title,
    image: input.lead.image,
    components: input.components,
    cost,
    deposit,
    fit: round(input.fit),
    quality: qualityScore(input.lead.vendor_rating, input.lead.vendor_reliability, input.fit),
    rationale: input.rationale,
    facts: input.facts,
  };
}

/**
 * Keeps the best options by quality plus the cheapest ones, so the Budget Agent
 * can still find a feasible package when money is tight.
 */
export function shortlist(options: PlanOption[], byQuality = 4, cheapest = 2): PlanOption[] {
  const best = [...options].sort((a, b) => b.quality - a.quality || a.cost - b.cost).slice(0, byQuality);
  const cheap = [...options].sort((a, b) => a.cost - b.cost || b.quality - a.quality).slice(0, cheapest);
  const seen = new Set<string>();
  const out: PlanOption[] = [];
  for (const o of [...best, ...cheap]) {
    const key = `${o.vendorId}:${o.components.map((c) => c.listingId).join(",")}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(o);
    }
  }
  return out.sort((a, b) => b.quality - a.quality || a.cost - b.cost);
}

export const pct = (a: number, b: number) => Math.round(((a - b) / b) * 100);
