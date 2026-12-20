import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CheckCircle, Clock, MapPin, Phone, ShieldCheck } from "@phosphor-icons/react/dist/ssr";
import { CompareToggle, CompareTray } from "@/components/market/MarketClient";
import { ListingCard } from "@/components/market/ListingCard";
import { Badge, Card, CardHeader, Stars } from "@/components/ui";
import { EventImage } from "@/components/ui/client";
import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { getVendorBySlug, listListings, vendorReviews } from "@/lib/repo/catalog";
import { CATEGORY_LABELS } from "@/lib/types";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const v = getVendorBySlug((await params).slug);
  return { title: v ? v.name : "Vendor" };
}

export default async function VendorPage({ params }: { params: Promise<{ slug: string }> }) {
  await requireUser();
  const v = getVendorBySlug((await params).slug);
  if (!v) notFound();
  const listings = listListings({ vendorId: v.id });
  const reviews = vendorReviews(v.id);
  const upcoming = all<{ date: string }>("SELECT DISTINCT date FROM order_items WHERE vendor_id = ? AND status = 'confirmed' AND date >= date('now') ORDER BY date LIMIT 6", v.id);
  const blackouts = all<{ date: string; reason: string }>("SELECT date, reason FROM blackout_dates WHERE vendor_id = ? AND date >= date('now') ORDER BY date LIMIT 6", v.id);
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <Link href="/marketplace" className="inline-flex items-center gap-1 button-sm text-plum-700 hover:underline"><ArrowLeft size={14} /> Marketplace</Link>
      <Card className="overflow-hidden">
        <div className="grid lg:grid-cols-5">
          <EventImage src={v.image.replace("w=900", "w=1400")} alt={`${v.name} in ${v.area}`} className="aspect-[16/10] h-full w-full lg:col-span-2 lg:aspect-auto" />
          <div className="p-6 lg:col-span-3 lg:p-8">
            <div className="flex flex-wrap items-center gap-2"><Badge tone="plum">{CATEGORY_LABELS[v.category]}</Badge>{v.verified ? <Badge tone="good"><ShieldCheck size={12} weight="fill" /> Verified</Badge> : <Badge>New partner</Badge>}</div>
            <h1 className="heading-4 mt-3 text-plum-950">{v.name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 body-6 text-muted">
              <Stars rating={v.rating} /><span>{v.reviews_count} reviews</span>
              <span className="flex items-center gap-1"><MapPin size={16} /> {v.area}, {v.city}</span>
              <span className="flex items-center gap-1"><Clock size={16} /> Replies in about {v.response_hours} h</span>
              {v.phone && <span className="flex items-center gap-1"><Phone size={16} /> {v.phone}</span>}
            </div>
            <p className="body-6 mt-4 text-plum-900">{v.description}</p>
            <div className="mt-4 flex flex-wrap gap-2">{v.tags.map((t) => <span key={t} className="rounded-lg bg-ivory-200 px-2 py-1 caption-4 text-plum-900">{t}</span>)}</div>
            <dl className="mt-6 grid grid-cols-3 gap-4">
              <div><dt className="caption-4 text-muted">On time delivery</dt><dd className="heading-6 tabular text-plum-950">{Math.round(v.reliability * 100)}%</dd></div>
              <div><dt className="caption-4 text-muted">In business since</dt><dd className="heading-6 tabular text-plum-950">{v.established ?? "New"}</dd></div>
              <div><dt className="caption-4 text-muted">Listings</dt><dd className="heading-6 tabular text-plum-950">{listings.length}</dd></div>
            </dl>
            <div className="mt-6"><CompareToggle vendorId={v.id} name={v.name} /></div>
          </div>
        </div>
      </Card>
      <section>
        <h2 className="heading-6 mb-4 text-plum-950">Packages, menus and rentals</h2>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">{listings.map((l) => <ListingCard key={l.id} l={l} />)}</div>
      </section>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Reviews" subtitle="From organizers who booked through EventPilot" />
          <ul className="divide-y divide-line px-6 pb-4 pt-2">
            {reviews.map((r) => (
              <li key={r.id} className="py-4">
                <div className="flex items-center justify-between"><p className="title-4 text-plum-950">{r.author}</p><Stars rating={r.rating} size="xs" /></div>
                <p className="body-6 mt-1 text-plum-900">{r.body}</p>
                <p className="caption-5 mt-1 text-muted">{r.event_type?.replace("_", " ")} · {formatDate(r.created_at)}</p>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="p-6">
          <h2 className="heading-6 text-plum-950">Availability</h2>
          <p className="caption-2 mt-1 text-muted">Dates already taken or blocked by the vendor</p>
          <ul className="mt-4 space-y-2">
            {[...upcoming.map((u) => ({ date: u.date, reason: "Booked" })), ...blackouts].sort((a, b) => a.date.localeCompare(b.date)).map((d, i) => (
              <li key={i} className="flex justify-between caption-2"><span className="tabular">{formatDate(d.date)}</span><Badge tone={d.reason === "Booked" ? "plum" : "warn"}>{d.reason}</Badge></li>
            ))}
            {upcoming.length + blackouts.length === 0 && <li className="flex items-center gap-2 caption-2 text-good"><CheckCircle size={16} weight="fill" /> Open on all upcoming dates</li>}
          </ul>
        </Card>
      </div>
      <CompareTray />
    </div>
  );
}
