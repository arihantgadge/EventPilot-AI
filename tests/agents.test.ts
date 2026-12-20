import { beforeAll, describe, expect, it } from "vitest";
import { getDb, get, run } from "@/lib/db";
import { planEvent, modifyEvent, affectedAgents } from "@/lib/agents/orchestrator";
import { buildSchedule } from "@/lib/agents/scheduling";
import { equipmentNeeds } from "@/lib/agents/rental";
import { mealTypeFor, platesFor } from "@/lib/agents/catering";
import { parseEventRequest } from "@/lib/ai/demo-parser";
import { addDays, nextWeekday, today } from "@/lib/dates";
import { getListing, listListings } from "@/lib/repo/catalog";

let userId: number;
const date = nextWeekday("saturday", addDays(today(), 60));

beforeAll(() => {
  getDb();
  userId = get<{ id: number }>("SELECT id FROM users WHERE email = 'demo@eventpilot.ai'")!.id;
});

const farewell = () => ({ ...parseEventRequest("Farewell party for 200 students in Pune within ₹50,000, vegetarian catering, decoration, venue, lighting and sound").requirements, date });

describe("agent calculations", () => {
  it("sizes catering and equipment from guest count", () => {
    expect(platesFor(200)).toBe(210);
    expect(platesFor(40)).toBe(45);
    expect(mealTypeFor({ startTime: "16:00", durationHours: 2 })).toBe("snacks");
    expect(mealTypeFor({ startTime: "18:00", durationHours: 4 })).toBe("full_meal");
    const mic = equipmentNeeds("sound", 300).find((n) => n.kind === "mic")!;
    expect(mic.quantity(listListings({ category: "sound" })[0])).toBe(4);
  });

  it("produces a plan whose balanced package fits the budget and respects capacity", async () => {
    const { plan, eventId } = await planEvent({ userId, requirements: farewell() });
    const bal = plan.packages.find((p) => p.tier === "balanced")!;
    expect(bal.total).toBeLessThanOrEqual(plan.netBudget);
    expect(plan.packages.find((p) => p.tier === "essential")!.total).toBeLessThanOrEqual(bal.total);
    for (const p of plan.packages) expect(p.total).toBe(p.items.reduce((s, i) => s + i.cost, 0));
    const venue = getListing(bal.items.find((i) => i.category === "venue")!.components[0].listingId)!;
    expect(venue.capacity_max!).toBeGreaterThanOrEqual(200);
    const catering = getListing(bal.items.find((i) => i.category === "catering")!.components[0].listingId)!;
    expect((catering.attributes as { pure_veg: boolean }).pure_veg).toBe(true);
    expect(plan.schedule.tasks.length).toBeGreaterThan(10);
    expect(get<{ n: number }>("SELECT COUNT(*) AS n FROM agent_runs WHERE event_id = ? AND kind = 'tool'", eventId)!.n).toBeGreaterThan(5);
  });

  it("excludes a venue that is already booked on the date", async () => {
    const { plan } = await planEvent({ userId, requirements: farewell() });
    const venueId = plan.packages.find((p) => p.tier === "balanced")!.items.find((i) => i.category === "venue")!.components[0].listingId;
    const l = getListing(venueId)!;
    const order = run("INSERT INTO orders (user_id, subtotal, total, payment_method, payment_ref) VALUES (?, 1, 1, 'upi', 'TEST')", userId).lastId;
    run("INSERT INTO order_items (order_id, listing_id, vendor_id, category, title, quantity, unit_price, line_total, date) VALUES (?, ?, ?, 'venue', 'x', 1, 1, 1, ?)", order, venueId, l.vendor_id, date);
    const again = await planEvent({ userId, requirements: farewell() });
    const ids = (again.plan.candidates.venue ?? []).map((o) => o.components[0].listingId);
    expect(ids).not.toContain(venueId);
  });

  it("recomputes only affected agents and keeps version history", async () => {
    expect(affectedAgents({ theme: "retro" })).toEqual(new Set(["decoration"]));
    expect(affectedAgents({ budget: 60000 })).toEqual(new Set());
    const { eventId } = await planEvent({ userId, requirements: farewell() });
    const r = await modifyEvent({ eventId, userId, instruction: "increase budget by 20k" });
    expect(r.version).toBe(2);
    expect(r.plan.requirements.budget).toBe(70000);
    expect(r.plan.reusedAgents).toEqual(expect.arrayContaining(["venue", "catering", "decoration", "rental"]));
    expect(r.diff!.totalAfter).toBeGreaterThanOrEqual(r.diff!.totalBefore);
    expect(get<{ n: number }>("SELECT COUNT(*) AS n FROM event_versions WHERE event_id = ?", eventId)!.n).toBe(2);
  });

  it("detects curfew and venue access conflicts", async () => {
    const req = { ...farewell(), startTime: "19:00", durationHours: 5 };
    const { plan } = await planEvent({ userId, requirements: req });
    const pkg = plan.packages.find((p) => p.tier === "balanced")!;
    const result = buildSchedule(req, pkg);
    const curfew = (getListing(pkg.items.find((i) => i.category === "venue")!.components[0].listingId)!.attributes as { curfew?: string }).curfew;
    if (curfew && curfew < "24:00") expect(result.conflicts.some((c) => c.title.includes("curfew"))).toBe(true);
  });
});
