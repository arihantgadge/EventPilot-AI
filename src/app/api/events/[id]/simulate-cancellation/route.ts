import { z } from "zod";
import { ApiError, intParam, parseBody, withUser } from "@/lib/api";
import { newContextFor } from "@/lib/agents/orchestrator";
import { runMonitoringScan } from "@/lib/agents/monitoring";
import { vendorCancel } from "@/lib/repo/bookings";
import { eventBookings, getEventForUser } from "@/lib/repo/events";
import { AGENT_STEP_DELAY_MS, ndjsonStream } from "@/lib/stream";
import { CATEGORIES } from "@/lib/types";

export const dynamic = "force-dynamic";

const Body = z.object({ category: z.enum(CATEGORIES).default("catering"), reason: z.string().max(200).default("Kitchen staff shortage on that date") });

/**
 * Demonstration control: the confirmed vendor in a category cancels, then the
 * Monitoring Agent detects it, finds a replacement and requests approval.
 */
export const POST = withUser<{ params: Promise<{ id: string }> }>(async (req, { params, user }) => {
  const id = intParam((await params).id);
  getEventForUser(id, user);
  const { category, reason } = await parseBody(req, Body);
  const booking = eventBookings(id).find((b) => b.category === category && b.status === "confirmed");
  if (!booking) throw new ApiError(404, `There is no confirmed ${category} booking to cancel. Book the event first.`);
  return ndjsonStream(async (send) => {
    const cancelled = vendorCancel(booking.vendor_id, id, reason);
    send({ type: "status", message: `${cancelled.vendor} cancelled ${cancelled.cancelled} item(s): ${reason}` });
    const ctx = newContextFor(user.id, id, (event) => send({ type: "activity", event }), AGENT_STEP_DELAY_MS);
    const result = await runMonitoringScan(id, ctx);
    send({ type: "complete", ...result });
  });
}, { role: "organizer" });
