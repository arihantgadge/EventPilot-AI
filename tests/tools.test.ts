import { beforeAll, describe, expect, it } from "vitest";
import { get, getDb } from "@/lib/db";
import { executeTool, TOOLS, toolInputSchema } from "@/lib/agents/tools";
import { createEvent } from "@/lib/repo/events";
import { parseEventRequest } from "@/lib/ai/demo-parser";

let organizer: number;
let vendor: number;
beforeAll(() => {
  getDb();
  organizer = get<{ id: number }>("SELECT id FROM users WHERE email = 'demo@eventpilot.ai'")!.id;
  vendor = get<{ id: number }>("SELECT id FROM users WHERE email = 'vendor@eventpilot.ai'")!.id;
});

describe("MCP compatible tools", () => {
  it("every tool exposes an object JSON schema", () => {
    expect(TOOLS).toHaveLength(13);
    for (const t of TOOLS) {
      const s = toolInputSchema(t);
      expect(s.type).toBe("object");
      expect(t.description.length).toBeGreaterThan(20);
    }
  });

  it("validates input before running", async () => {
    await expect(executeTool("check_availability", { listingId: "x" }, { userId: organizer, role: "organizer" })).rejects.toThrow();
  });

  it("returns compact vendor search results with availability", async () => {
    const r = (await executeTool("search_vendors", { category: "venue", city: "Pune", date: "2030-05-04", limit: 3 }, { userId: organizer, role: "organizer" })) as { count: number; results: { availability: { available: boolean } }[] };
    expect(r.count).toBe(3);
    expect(r.results[0].availability.available).toBe(true);
  });

  it("restricts vendor accounts and enforces event ownership", async () => {
    await expect(executeTool("list_events", {}, { userId: vendor, role: "vendor" })).rejects.toThrow(/Vendor accounts/);
    const ev = { id: createEvent(organizer, parseEventRequest("Birthday for 50 guests in Pune, budget 40k").requirements, null) };
    const other = get<{ id: number }>("SELECT id FROM users WHERE email = 'rahul@example.in'")!.id;
    await expect(executeTool("get_event_plan", { eventId: ev.id }, { userId: other, role: "organizer" })).rejects.toThrow(/access/);
  });
});
