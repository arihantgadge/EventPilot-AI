import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import { AddToCart } from "@/components/market/MarketClient";
import { Badge, Card, CardHeader, Stars } from "@/components/ui";
import { EventImage } from "@/components/ui/client";
import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { formatDate, formatINR, unitLabel } from "@/lib/format";
import { getListing, marketStats } from "@/lib/repo/catalog";
import { CATEGORY_LABELS } from "@/lib/types";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const l = getListing(Number((await params).id));
  return { title: l?.title ?? "Listing" };
}

export default async function ListingPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const l = getListing(Number((await params).id));
  if (!l) notFound();
  const stats = marketStats(l.category, l.vendor_city, l.unit);
  const history = all<{ old_price: number; new_price: number; changed_at: string }>("SELECT * FROM price_history WHERE listing_id = ? ORDER BY id DESC LIMIT 5", l.id);
  const booked = all<{ date: string; qty: number }>("SELECT date, SUM(quantity) AS qty FROM order_items WHERE listing_id = ? AND status = 'confirmed' AND date >= date('now') GROUP BY date ORDER BY date LIMIT 8", l.id);
  const attrs = Object.entries(l.attributes).filter(([, v]) => typeof v !== "object" || Array.isArray(v));
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Link href={`/vendors/${l.vendor_slug}`} className="inline-flex items-center gap-1 button-sm text-plum-700 hover:underline"><ArrowLeft size={14} /> {l.vendor_name}</Link>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <EventImage src={l.image.replace("w=700", "w=1200")} alt={l.title} className="aspect-[4/3] w-full rounded-2xl" />
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2"><Badge tone="plum">{CATEGORY_LABELS[l.category]}</Badge><Badge>{l.kind}</Badge></div>
          <h1 className="heading-4 text-plum-950">{l.title}</h1>
          <p className="body-6 text-muted">by <Link href={`/vendors/${l.vendor_slug}`} className="text-plum-700 underline">{l.vendor_name}</Link>, {l.vendor_area} · <Stars rating={l.vendor_rating} size="xs" /></p>
          <p className="body-6 text-plum-900">{l.description}</p>
          <p className="heading-5 tabular text-plum-950">{formatINR(l.price)} <span className="body-6 text-muted">{unitLabel(l.unit)}</span></p>
          <ul className="space-y-1 caption-2 text-plum-900">
            {l.min_qty > 1 && <li>Minimum order {l.min_qty}</li>}
            {l.capacity_max && <li>Capacity {l.capacity_min} to {l.capacity_max} guests</li>}
            {l.stock != null && <li>{l.stock} units in the vendor's inventory</li>}
            {l.deposit > 0 && <li>Refundable deposit {formatINR(l.deposit)} per unit</li>}
            {stats && <li>{l.price <= stats.median ? `${Math.round(((stats.median - l.price) / stats.median) * 100)}% below` : `${Math.round(((l.price - stats.median) / stats.median) * 100)}% above`} the {l.vendor_city} median of {formatINR(stats.median)} ({stats.count} comparable listings)</li>}
          </ul>
          <div className="max-w-xs"><AddToCart listingId={l.id} title={l.title} minQty={l.min_qty} stock={l.stock} unit={l.unit} /></div>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="p-6"><CardHeader title="Details" flush className="mb-3" /><dl className="space-y-1">{attrs.map(([k, v]) => <div key={k} className="flex justify-between gap-3 caption-2"><dt className="capitalize text-muted">{k.replaceAll("_", " ")}</dt><dd className="text-right text-plum-900">{Array.isArray(v) ? v.join(", ") : String(v)}</dd></div>)}</dl></Card>
        <Card className="p-6"><CardHeader title="Booked dates" flush className="mb-3" />{booked.length === 0 ? <p className="caption-2 text-good">No bookings yet on upcoming dates.</p> : <ul className="space-y-1">{booked.map((b) => <li key={b.date} className="flex justify-between caption-2"><span>{formatDate(b.date)}</span><span className="tabular">{l.stock != null ? `${b.qty} of ${l.stock} reserved` : "Booked"}</span></li>)}</ul>}</Card>
        <Card className="p-6"><CardHeader title="Price history" flush className="mb-3" />{history.length === 0 ? <p className="caption-2 text-muted">Price unchanged.</p> : <ul className="space-y-1">{history.map((h, i) => <li key={i} className="flex justify-between caption-2"><span>{formatDate(h.changed_at)}</span><span className="tabular">{formatINR(h.old_price)} → {formatINR(h.new_price)}</span></li>)}</ul>}</Card>
      </div>
    </div>
  );
}
