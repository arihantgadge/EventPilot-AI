import { formatINR } from "../format";
import type { Listing } from "../repo/catalog";
import type { Diet, EventRequirements, PlanOption } from "../types";
import type { AgentContext } from "./context";
import { component, makeOption, pct, shortlist } from "./options";
import { callTool } from "./tools";

export interface CateringResult {
  options: PlanOption[];
  plates: number;
  mealType: "full_meal" | "snacks";
  rejected: { name: string; reason: string }[];
}

/** Guests plus a 5% buffer (minimum five plates) so late confirmations still eat. */
export function platesFor(guests: number): number {
  return guests + Math.max(5, Math.ceil(guests * 0.05));
}

/** A full meal is needed when the event runs three hours or more, or overlaps dinner time. */
export function mealTypeFor(req: Pick<EventRequirements, "startTime" | "durationHours">): "full_meal" | "snacks" {
  const [h, m] = req.startTime.split(":").map(Number);
  const start = h + m / 60;
  const end = start + req.durationHours;
  const overlapsLunch = start < 14 && end > 12.5;
  const overlapsDinner = start < 22 && end > 19.5;
  return req.durationHours >= 3 || overlapsLunch || overlapsDinner ? "full_meal" : "snacks";
}

export function dietMatches(diet: Diet, attrs: { diet?: string[]; pure_veg?: boolean }): boolean {
  const d = attrs.diet ?? [];
  switch (diet) {
    case "veg": return d.includes("veg") && attrs.pure_veg === true;
    case "jain": return d.includes("jain");
    case "vegan": return d.includes("vegan");
    case "non_veg":
    case "mixed": return d.includes("non_veg");
  }
}

export async function runCateringAgent(req: EventRequirements, ctx: AgentContext): Promise<CateringResult> {
  const plates = platesFor(req.guestCount);
  const mealType = mealTypeFor(req);
  ctx.log("catering", "start", `Comparing ${req.dietary.replace("_", " ")} menus for ${plates} plates (${req.guestCount} guests + buffer)`);
  await ctx.pause();
  const found = (await callTool("search_vendors", { category: "catering", city: req.city, date: req.date, limit: 60 }, ctx, "catering")) as {
    results: (Listing & { availability: { available: boolean; reason: string | null } })[];
  };
  const market = (await callTool("get_market_rates", { category: "catering", city: req.city, unit: "plate" }, ctx, "catering")) as { median: number; low: number; high: number } | null;

  const options: PlanOption[] = [];
  const rejected: CateringResult["rejected"] = [];
  for (const l of found.results) {
    const a = l.attributes as { diet?: string[]; pure_veg?: boolean; meal?: string; courses?: number; live_counters?: number; cuisine?: string; menu?: string[] };
    if (!dietMatches(req.dietary, a)) { rejected.push({ name: `${l.vendor_name}: ${l.title}`, reason: `Does not meet ${req.dietary.replace("_", " ")} requirement` }); continue; }
    if (mealType === "full_meal" && a.meal === "snacks") { rejected.push({ name: `${l.vendor_name}: ${l.title}`, reason: "Snacks only, your event needs a full meal" }); continue; }
    if (!l.availability.available) { rejected.push({ name: l.vendor_name, reason: l.availability.reason ?? "Unavailable" }); continue; }
    const courses = a.courses ?? 4;
    const fit = Math.min(1, 0.55 + courses * 0.04 + (a.live_counters ?? 0) * 0.05 + (req.dietary === "veg" && a.pure_veg ? 0.05 : 0));
    const comp = component(l, plates);
    const facts = [
      `${formatINR(l.price)} per plate × ${comp.quantity} plates`,
      `${a.cuisine ?? "Indian"}, ${courses} courses${a.live_counters ? `, ${a.live_counters} live counters` : ""}`,
    ];
    if (market) facts.push(`${Math.abs(pct(l.price, market.median))}% ${l.price <= market.median ? "below" : "above"} the ${req.city} median of ${formatINR(market.median)}`);
    if (comp.quantity > plates) facts.push(`Minimum order ${l.min_qty} plates`);
    options.push(makeOption({
      category: "catering",
      lead: l,
      components: [comp],
      fit,
      facts,
      title: `${l.title} (${l.vendor_name})`,
      rationale: `${a.menu?.slice(0, 3).join(", ") ?? l.description}. ${comp.quantity} plates cost ${formatINR(comp.lineTotal)}.`,
    }));
  }
  const list = shortlist(options);
  ctx.log("catering", "result", list.length ? `Shortlisted ${list.length} menus from ${formatINR(Math.min(...list.map((o) => o.cost)))} to ${formatINR(Math.max(...list.map((o) => o.cost)))}` : `No caterer matches a ${req.dietary} menu in ${req.city}`, {
    plates, mealType, marketMedianPerPlate: market?.median ?? null,
    shortlisted: list.map((o) => ({ vendor: o.vendorName, perPlate: o.components[0].unitPrice, cost: o.cost, quality: o.quality })),
  });
  ctx.memory.set("catering.plates", plates, "catering");
  return { options: list, plates, mealType, rejected };
}
