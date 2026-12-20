import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, PageHeader, Stars, Stat } from "@/components/ui";
import { VendorConsole, type VBlackout, type VBooking, type VListing, type VQuote } from "@/components/vendor/VendorConsole";
import { requireUser } from "@/lib/auth";
import { all, get } from "@/lib/db";
import { formatINR } from "@/lib/format";
import { getVendorForUser } from "@/lib/repo/catalog";

export const metadata: Metadata = { title: "Vendor dashboard" };

export default async function VendorDashboard() {
  const user = await requireUser("vendor");
  const v = getVendorForUser(user.id);
  if (!v) return <EmptyState title="No vendor profile" body="This account is not linked to a vendor profile." />;
  const bookings = all<VBooking>(
    `SELECT oi.event_id, COALESCE(e.title, 'Direct order') AS event_title, oi.date, GROUP_CONCAT(oi.quantity || ' × ' || oi.title, ', ') AS items, SUM(oi.line_total) AS total, oi.status, u.name AS organizer
     FROM order_items oi LEFT JOIN events e ON e.id = oi.event_id JOIN orders o ON o.id = oi.order_id JOIN users u ON u.id = o.user_id
     WHERE oi.vendor_id = ? AND oi.date >= date('now') GROUP BY oi.event_id, oi.status, oi.date ORDER BY oi.date`, v.id);
  const listings = all<VListing>("SELECT id, title, description, price, unit, stock, active, kind, min_qty FROM listings WHERE vendor_id = ? ORDER BY price", v.id);
  const quotes = all<VQuote>("SELECT q.id, e.title AS event_title, q.amount, q.counter_amount, q.counter_message, q.status FROM quotations q JOIN events e ON e.id = q.event_id WHERE q.vendor_id = ? AND q.status IN ('countered','vendor_countered','accepted') ORDER BY q.id DESC LIMIT 10", v.id);
  const blackouts = all<VBlackout>("SELECT id, date, reason FROM blackout_dates WHERE vendor_id = ? AND date >= date('now') ORDER BY date", v.id);
  const revenue = get<{ s: number | null }>("SELECT SUM(line_total) AS s FROM order_items WHERE vendor_id = ? AND status IN ('confirmed','completed') AND created_at >= datetime('now', '-90 days')", v.id)?.s ?? 0;
  const lifetime = get<{ s: number | null; n: number }>("SELECT SUM(line_total) AS s, COUNT(DISTINCT order_id) AS n FROM order_items WHERE vendor_id = ? AND status IN ('confirmed','completed')", v.id);
  const cancelled = get<{ n: number }>("SELECT COUNT(*) AS n FROM order_items WHERE vendor_id = ? AND status IN ('cancelled_by_vendor','replaced')", v.id)?.n ?? 0;
  const upcoming = bookings.filter((b) => b.status === "confirmed");
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader eyebrow="Vendor dashboard" title={v.name} subtitle={<span className="flex flex-wrap items-center gap-2">{v.area}, {v.city} · <Stars rating={v.rating} /> · {v.reviews_count} reviews · <Link href={`/vendors/${v.slug}`} className="text-plum-700 underline">View public profile</Link></span>} />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Revenue, last 90 days" value={formatINR(revenue)} hint={`${formatINR(lifetime?.s ?? 0)} lifetime`} />
        <Stat label="Upcoming bookings" value={upcoming.length} hint={upcoming[0] ? `Next on ${upcoming[0].date}` : "None scheduled"} />
        <Stat label="Orders fulfilled" value={lifetime?.n ?? 0} hint={`${cancelled} cancellation${cancelled === 1 ? "" : "s"}`} tone={cancelled ? "warn" : "good"} />
        <Stat label="On time delivery" value={`${Math.round(v.reliability * 100)}%`} hint="Used by agents when ranking you" />
      </div>
      <VendorConsole bookings={bookings} listings={listings} quotes={quotes} blackouts={blackouts} />
    </div>
  );
}
