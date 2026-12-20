import { formatINR } from "../format";
import { checkAvailability, listListings, type Listing } from "../repo/catalog";
import type { Category, EventRequirements, PlanOption } from "../types";
import type { AgentContext } from "./context";
import { component, makeOption, shortlist } from "./options";
import { callTool } from "./tools";

export const RENTAL_CATEGORIES: Category[] = ["sound", "lighting", "av", "furniture", "photography"];

interface Need {
  kind: string;
  quantity: (l: Listing) => number;
  optional?: boolean;
  why: string;
}

/** Equipment quantities derived from guest count. These rules are what the Rental Agent calculates. */
export function equipmentNeeds(category: Category, guests: number): Need[] {
  switch (category) {
    case "sound":
      return [
        { kind: "speaker", quantity: (l) => Math.ceil(guests / Number(l.attributes.coverage_guests ?? 250)), why: "one pair per its rated guest coverage" },
        { kind: "mic", quantity: () => 2 + Math.floor(guests / 150), why: "two for hosts plus one per 150 guests" },
        { kind: "mixer", quantity: () => 1, why: "one mixer for all inputs" },
      ];
    case "lighting":
      return [
        { kind: "par", quantity: (l) => Math.ceil(guests / Number(l.attributes.coverage_guests ?? 120)), why: "one 8 fixture set per 120 guests" },
        { kind: "fairy", quantity: () => 2, optional: true, why: "two curtains for the stage and photo corner" },
      ];
    case "av":
      return [
        { kind: "projector", quantity: () => 1, why: "slideshow and presentations" },
        { kind: "screen", quantity: () => 1, optional: true, why: "projection surface" },
      ];
    case "furniture":
      return [
        { kind: "chair", quantity: () => guests, why: "one chair per guest" },
        { kind: "table", quantity: () => Math.ceil(guests / 8), why: "one 8 seater table per 8 guests" },
      ];
    default:
      return [];
  }
}

export interface BundleResult {
  category: Category;
  options: PlanOption[];
  skipped: { vendor: string; reason: string }[];
}

/** Builds one bundle per vendor that can supply every required item in stock on the date. */
export function buildBundles(category: Category, req: Pick<EventRequirements, "guestCount" | "city" | "date" | "durationHours">, excludeEventId?: number): BundleResult {
  const skipped: BundleResult["skipped"] = [];
  const listings = listListings({ category, city: req.city });

  if (category === "photography") {
    const options = listings
      .map((l) => {
        const avail = checkAvailability(l, req.date, 1, excludeEventId);
        if (!avail.available) { skipped.push({ vendor: l.vendor_name, reason: avail.reason ?? "Unavailable" }); return null; }
        const hours = Number(l.attributes.hours ?? 4);
        const fit = Math.min(1, 0.55 + (hours >= req.durationHours ? 0.25 : 0) + ((l.attributes.deliverables as string[] | undefined)?.length ?? 1) * 0.1);
        return makeOption({
          category, lead: l, components: [component(l, 1)], fit,
          facts: [`${hours} hours of coverage`, ...((l.attributes.deliverables as string[]) ?? [])],
          rationale: `${l.title} by ${l.vendor_name} for ${formatINR(l.price)}${hours < req.durationHours ? `, covers ${hours} of your ${req.durationHours} hours` : ""}.`,
        });
      })
      .filter((o): o is PlanOption => o !== null);
    return { category, options, skipped };
  }

  const needs = equipmentNeeds(category, req.guestCount);
  const byVendor = new Map<number, Listing[]>();
  for (const l of listings) byVendor.set(l.vendor_id, [...(byVendor.get(l.vendor_id) ?? []), l]);

  const options: PlanOption[] = [];
  for (const [, items] of byVendor) {
    const comps = [];
    const facts: string[] = [];
    let missingRequired: string | null = null;
    let optionalMissing = 0;
    for (const need of needs) {
      const candidates = items.filter((l) => l.attributes.kind === need.kind).sort((a, b) => a.price - b.price);
      const pick = candidates.find((l) => checkAvailability(l, req.date, need.quantity(l), excludeEventId).available);
      if (!pick) {
        if (need.optional) { optionalMissing++; continue; }
        const why = candidates.length ? checkAvailability(candidates[0], req.date, need.quantity(candidates[0]), excludeEventId).reason : `No ${need.kind} in catalogue`;
        missingRequired = `${need.kind}: ${why}`;
        break;
      }
      const qty = need.quantity(pick);
      comps.push(component(pick, qty));
      facts.push(`${qty} × ${pick.title} (${need.why})`);
    }
    if (missingRequired) { skipped.push({ vendor: items[0].vendor_name, reason: missingRequired }); continue; }
    if (comps.length === 0) continue;
    const lead = items[0];
    const fit = 0.85 + (optionalMissing === 0 ? 0.15 : 0);
    const cost = comps.reduce((s, c) => s + c.lineTotal, 0);
    options.push(makeOption({
      category, lead, components: comps, fit, facts,
      title: `${category === "av" ? "Projector & AV" : category[0].toUpperCase() + category.slice(1)} bundle by ${lead.vendor_name}`,
      rationale: `${comps.length} items sized for ${req.guestCount} guests for ${formatINR(cost)}${comps.some((c) => c.deposit) ? `, refundable deposit ${formatINR(comps.reduce((s, c) => s + c.deposit, 0))}` : ""}.`,
    }));
  }
  return { category, options, skipped };
}

export interface RentalResult {
  byCategory: Partial<Record<Category, PlanOption[]>>;
  skipped: { category: Category; vendor: string; reason: string }[];
}

export async function runRentalAgent(req: EventRequirements, ctx: AgentContext, categories: Category[]): Promise<RentalResult> {
  ctx.log("rental", "start", `Building equipment bundles for ${categories.join(", ")}`);
  await ctx.pause();
  const byCategory: RentalResult["byCategory"] = {};
  const skipped: RentalResult["skipped"] = [];
  for (const category of categories) {
    const result = (await callTool("build_equipment_bundle", { category, guestCount: req.guestCount, city: req.city, date: req.date, durationHours: req.durationHours, excludeEventId: ctx.eventId ?? undefined }, ctx, "rental")) as BundleResult;
    byCategory[category] = shortlist(result.options, 3, 2);
    skipped.push(...result.skipped.map((s) => ({ category, ...s })));
    if (result.options.length === 0) ctx.log("rental", "warning", `No ${category} supplier in ${req.city} has enough stock on ${req.date}`, result.skipped);
  }
  ctx.log("rental", "result", `Prepared ${Object.values(byCategory).reduce((s, o) => s + (o?.length ?? 0), 0)} bundles across ${categories.length} categories`, {
    bundles: Object.fromEntries(Object.entries(byCategory).map(([k, v]) => [k, v?.map((o) => ({ vendor: o.vendorName, cost: o.cost, items: o.components.map((c) => `${c.quantity}× ${c.title}`) }))])),
  });
  return { byCategory, skipped };
}
