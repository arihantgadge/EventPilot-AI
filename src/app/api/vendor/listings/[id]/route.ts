import { z } from "zod";
import { ApiError, intParam, ok, parseBody, withUser } from "@/lib/api";
import { all, get, run, tx } from "@/lib/db";
import { formatINR } from "@/lib/format";
import { getListing, getVendorForUser } from "@/lib/repo/catalog";
import { notify } from "@/lib/repo/notifications";

const Patch = z.object({ price: z.number().int().min(1).max(10_000_000).optional(), stock: z.number().int().min(0).max(100000).nullable().optional(), active: z.boolean().optional(), title: z.string().trim().min(3).max(120).optional(), description: z.string().trim().min(5).max(600).optional() });

/** Vendors manage their own listings. A price change alerts organizers whose unbooked plans use it. */
export const PATCH = withUser<{ params: Promise<{ id: string }> }>(async (req, { params, user }) => {
  const id = intParam((await params).id);
  const vendor = getVendorForUser(user.id);
  const listing = getListing(id);
  if (!vendor || !listing || listing.vendor_id !== vendor.id) throw new ApiError(404, "Listing not found in your catalogue.");
  const b = await parseBody(req, Patch);
  const alerted = tx(() => {
    if (b.title !== undefined) run("UPDATE listings SET title = ? WHERE id = ?", b.title, id);
    if (b.description !== undefined) run("UPDATE listings SET description = ? WHERE id = ?", b.description, id);
    if (b.stock !== undefined) run("UPDATE listings SET stock = ? WHERE id = ?", b.stock, id);
    if (b.active !== undefined) run("UPDATE listings SET active = ? WHERE id = ?", b.active ? 1 : 0, id);
    let count = 0;
    if (b.price !== undefined && b.price !== listing.price) {
      run("UPDATE listings SET price = ? WHERE id = ?", b.price, id);
      run("INSERT INTO price_history (listing_id, old_price, new_price) VALUES (?, ?, ?)", id, listing.price, b.price);
      const affected = all<{ id: number; organizer_id: number; title: string; preferences: string }>(
        `SELECT DISTINCT e.id, e.organizer_id, e.title, u.preferences FROM events e JOIN event_versions v ON v.event_id = e.id AND v.version = e.current_version
         JOIN users u ON u.id = e.organizer_id
         WHERE e.status IN ('planning','planned') AND v.plan LIKE ?`, `%"listingId":${id},%`);
      for (const ev of affected) {
        if ((JSON.parse(ev.preferences || "{}") as { priceAlerts?: boolean }).priceAlerts === false) continue;
        notify({ userId: ev.organizer_id, eventId: ev.id, type: "price_change", title: `Price change: ${listing.title}`, body: `${vendor.name} changed the price from ${formatINR(listing.price)} to ${formatINR(b.price)}. Replan ${ev.title} to see the impact.`, link: `/events/${ev.id}` });
        count++;
      }
    }
    return count;
  });
  return ok({ ok: true, organizersAlerted: alerted });
}, { role: "vendor" });
