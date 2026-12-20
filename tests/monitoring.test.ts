import { beforeAll, describe, expect, it } from "vitest";
import { get, getDb } from "@/lib/db";
import { createContext } from "@/lib/agents/context";
import { planEvent } from "@/lib/agents/orchestrator";
import { runMonitoringScan } from "@/lib/agents/monitoring";
import { parseEventRequest } from "@/lib/ai/demo-parser";
import { checkout, decideApproval, vendorCancel } from "@/lib/repo/bookings";
import { addPackageToCart } from "@/lib/repo/cart";
import { addDays, nextWeekday, today } from "@/lib/dates";
import { committedSpend, eventBookings, latestVersion, pendingApprovals } from "@/lib/repo/events";

let userId: number;
beforeAll(() => { getDb(); userId = get<{ id: number }>("SELECT id FROM users WHERE email = 'demo@eventpilot.ai'")!.id; });

describe("cancellation → monitoring → approval", () => {
  it("finds an affordable replacement, explains the impact and waits for approval", async () => {
    const date = nextWeekday("sunday", addDays(today(), 90));
    const req = { ...parseEventRequest("Farewell for 200 students in Pune within 50000 with veg catering, decoration, venue, lighting and sound").requirements, date };
    const { eventId, plan } = await planEvent({ userId, requirements: req });
    const pkg = plan.packages.find((p) => p.tier === plan.recommendedTier)!;
    addPackageToCart(userId, eventId, pkg.items.flatMap((i) => i.components.map((c) => ({ listingId: c.listingId, quantity: c.quantity, days: c.days }))));
    checkout(userId, { method: "upi", upiId: "test@okicici", contactName: "Test", contactPhone: "9876543210" });
    expect(committedSpend(eventId)).toBe(pkg.total);

    const catering = eventBookings(eventId).find((b) => b.category === "catering")!;
    vendorCancel(catering.vendor_id, eventId, "Staff shortage");
    const scan = await runMonitoringScan(eventId, createContext({ userId, eventId }));
    expect(scan.approvalsCreated).toHaveLength(1);
    const [approval] = pendingApprovals(eventId);
    const p = approval.payload as { replacement: { vendorId: number; cost: number }; otherCommitted: number; newTotal: number; delta: number; oldCost: number; budget: number };
    expect(p.replacement.vendorId).not.toBe(catering.vendor_id);
    expect(p.newTotal).toBe(p.otherCommitted + p.replacement.cost);
    expect(p.delta).toBe(p.replacement.cost - p.oldCost);
    expect(p.newTotal).toBeLessThanOrEqual(p.budget);

    // Nothing is booked until the organizer approves.
    expect(eventBookings(eventId).filter((b) => b.category === "catering" && b.status === "confirmed")).toHaveLength(0);
    // A second scan does not duplicate the proposal.
    expect((await runMonitoringScan(eventId, createContext({ userId, eventId }))).approvalsCreated).toHaveLength(0);

    const before = latestVersion(eventId)!.version;
    expect(decideApproval(approval.id, userId, "approve").status).toBe("approved");
    const after = eventBookings(eventId);
    expect(after.find((b) => b.id === catering.id)!.status).toBe("replaced");
    expect(after.some((b) => b.category === "catering" && b.status === "confirmed" && b.vendor_id === p.replacement.vendorId)).toBe(true);
    expect(latestVersion(eventId)!.version).toBe(before + 1);
    expect(committedSpend(eventId)).toBe(p.newTotal);
  });

  it("rejects decisions from anyone but the organizer", async () => {
    const other = get<{ id: number }>("SELECT id FROM users WHERE email = 'vendor@eventpilot.ai'")!.id;
    const pending = get<{ id: number }>("SELECT id FROM approvals ORDER BY id DESC LIMIT 1");
    if (pending) expect(() => decideApproval(pending.id, other, "approve")).toThrow();
  });
});
