import { z } from "zod";
import { ApiError, ok, parseBody, withUser } from "@/lib/api";
import { get } from "@/lib/db";
import { createContext } from "@/lib/agents/context";
import { runMonitoringScan } from "@/lib/agents/monitoring";
import { vendorCancel } from "@/lib/repo/bookings";
import { getVendorForUser } from "@/lib/repo/catalog";

const Body = z.object({ action: z.literal("cancel"), eventId: z.number().int(), reason: z.string().trim().min(5, "Tell the organizer why you are cancelling").max(200) });

/**
 * A vendor cancels a confirmed booking. The organizer's Monitoring Agent runs immediately
 * and prepares a replacement proposal that waits for the organizer's approval.
 */
export const POST = withUser(async (req, { user }) => {
  const vendor = getVendorForUser(user.id);
  if (!vendor) throw new ApiError(404, "No vendor profile is linked to this account.");
  const b = await parseBody(req, Body);
  const result = vendorCancel(vendor.id, b.eventId, b.reason);
  const organizer = get<{ organizer_id: number; preferences: string }>("SELECT e.organizer_id, u.preferences FROM events e JOIN users u ON u.id = e.organizer_id WHERE e.id = ?", b.eventId)!;
  if ((JSON.parse(organizer.preferences || "{}") as { autoMonitor?: boolean }).autoMonitor === false) {
    return ok({ ...result, replacementProposed: false });
  }
  const scan = await runMonitoringScan(b.eventId, createContext({ userId: organizer.organizer_id, eventId: b.eventId }));
  return ok({ ...result, replacementProposed: scan.approvalsCreated.length > 0 });
}, { role: "vendor" });
