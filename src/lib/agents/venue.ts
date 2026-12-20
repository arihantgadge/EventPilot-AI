import { minutesOf, at } from "../dates";
import { formatINR } from "../format";
import type { Listing } from "../repo/catalog";
import type { EventRequirements, PlanOption } from "../types";
import type { AgentContext } from "./context";
import { component, makeOption, shortlist } from "./options";
import { callTool } from "./tools";

export interface VenueResult {
  options: PlanOption[];
  rejected: { name: string; reason: string }[];
}

/** Utilisation between 55% and 90% of maximum capacity is ideal. */
export function capacityFit(guests: number, min: number, max: number): number {
  const u = guests / max;
  let fit = u >= 0.55 && u <= 0.9 ? 1 : u > 0.9 ? 1 - (u - 0.9) * 4 : 0.6 + (u / 0.55) * 0.4;
  if (guests < min) fit -= 0.25;
  return Math.max(0, Math.min(1, fit));
}

export function endTime(req: EventRequirements): string {
  return at(req.date, req.startTime, req.durationHours);
}

export async function runVenueAgent(req: EventRequirements, ctx: AgentContext): Promise<VenueResult> {
  ctx.log("venue", "start", `Searching venues in ${req.city} for ${req.guestCount} guests on ${req.date}`);
  await ctx.pause();
  const found = (await callTool("search_vendors", { category: "venue", city: req.city, minCapacity: req.guestCount, date: req.date, limit: 50 }, ctx, "venue")) as {
    results: (Listing & { availability: { available: boolean; reason: string | null } })[];
  };
  const furniture = (await callTool("search_vendors", { category: "furniture", city: req.city, date: req.date, limit: 20 }, ctx, "venue")) as {
    results: (Listing & { availability: { available: boolean } })[];
  };
  const chair = furniture.results.filter((l) => l.attributes.kind === "chair" && l.availability.available).sort((a, b) => a.price - b.price)[0];
  const table = furniture.results.filter((l) => l.attributes.kind === "table" && l.availability.available).sort((a, b) => a.price - b.price)[0];

  const options: PlanOption[] = [];
  const rejected: VenueResult["rejected"] = [];
  const eventEnd = minutesOf(endTime(req));

  for (const l of found.results) {
    const max = l.capacity_max ?? 0;
    const min = l.capacity_min ?? 0;
    if (max < req.guestCount) { rejected.push({ name: l.vendor_name, reason: `Holds ${max}, you need ${req.guestCount}` }); continue; }
    if (min > req.guestCount * 1.25) { rejected.push({ name: l.vendor_name, reason: `Minimum ${min} guests, too large for ${req.guestCount}` }); continue; }
    if (!l.availability.available) { rejected.push({ name: l.vendor_name, reason: l.availability.reason ?? "Unavailable" }); continue; }

    const a = l.attributes as { seating_included?: boolean; curfew?: string; indoor?: boolean; ac?: boolean; access_hours_before?: number; amenities?: string[] };
    let fit = capacityFit(req.guestCount, min, max);
    const facts = [`Capacity ${min} to ${max}`, a.indoor ? (a.ac ? "Indoor, air conditioned" : "Indoor") : "Open air or semi open"];
    if (a.curfew) {
      const curfew = minutesOf(at(req.date, a.curfew));
      if (curfew < eventEnd) {
        fit -= 0.3;
        facts.push(`Curfew ${a.curfew} is before your ${endTime(req).slice(11)} finish`);
      } else facts.push(`Curfew ${a.curfew}`);
    }
    const components = [component(l, 1)];
    let title = l.title;
    if (a.seating_included === false) {
      if (!chair || !table) { rejected.push({ name: l.vendor_name, reason: "Needs furniture and no seating rental is available" }); continue; }
      components.push(component(chair, req.guestCount), component(table, Math.ceil(req.guestCount / 8)));
      title = `${l.title} + seating for ${req.guestCount}`;
      facts.push(`Includes ${req.guestCount} chairs and ${Math.ceil(req.guestCount / 8)} tables from ${chair.vendor_name}`);
      fit -= 0.05;
    }
    const opt = makeOption({
      category: "venue",
      lead: l,
      components,
      fit,
      title,
      facts,
      rationale: `${l.vendor_name} in ${l.vendor_area} fits ${req.guestCount} guests at ${Math.round((req.guestCount / max) * 100)}% of capacity for ${formatINR(components.reduce((s, c) => s + c.lineTotal, 0))}.`,
    });
    options.push(opt);
  }

  const list = shortlist(options);
  ctx.log("venue", "result", list.length ? `Shortlisted ${list.length} venues, best match ${list[0].vendorName}` : `No venue in ${req.city} can host ${req.guestCount} guests on ${req.date}`, {
    shortlisted: list.map((o) => ({ vendor: o.vendorName, cost: o.cost, quality: o.quality })),
    rejected,
  });
  if (list[0]) ctx.memory.set("venue.best", { vendor: list[0].vendorName, cost: list[0].cost }, "venue");
  return { options: list, rejected };
}
