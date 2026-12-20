import Link from "next/link";
import { CheckCircle, MapPin, XCircle } from "@phosphor-icons/react/dist/ssr";
import { formatINR, unitLabel } from "@/lib/format";
import { CATEGORY_LABELS, type Category } from "@/lib/types";
import { Badge, Card, Stars } from "../ui";
import { EventImage } from "../ui/client";
import { CompareToggle } from "./MarketClient";

export interface VendorCardData { id: number; name: string; slug: string; category: Category; city: string; area: string; rating: number; reviews_count: number; image: string; tags: string[]; min_price: number; price_unit: string; verified: number; response_hours: number; availability?: { available: boolean; reason: string | null } | null }

export function VendorCard({ v }: { v: VendorCardData }) {
  return (
    <Card className="group flex flex-col overflow-hidden transition-[transform,box-shadow] duration-500 ease-expo hover:-translate-y-1 hover:shadow-lg">
      <Link href={`/vendors/${v.slug}`} className="relative block aspect-[4/3] overflow-hidden" aria-label={`View ${v.name}`}>
        <EventImage src={v.image} alt={`${v.name}, ${CATEGORY_LABELS[v.category]} in ${v.area}`} className="h-full w-full transition-transform duration-500 ease-expo group-hover:scale-105" />
        <span className="absolute left-3 top-3"><Badge tone="plum">{CATEGORY_LABELS[v.category]}</Badge></span>
        {v.availability && <span className="absolute right-3 top-3">{v.availability.available ? <Badge tone="good"><CheckCircle size={12} weight="fill" /> Available</Badge> : <Badge tone="bad"><XCircle size={12} weight="fill" /> {v.availability.reason ?? "Unavailable"}</Badge>}</span>}
      </Link>
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <Link href={`/vendors/${v.slug}`} className="title-3 text-plum-950 hover:underline">{v.name}</Link>
          <Stars rating={v.rating} />
        </div>
        <p className="mt-1 flex items-center gap-1 caption-2 text-muted"><MapPin size={14} /> {v.area}, {v.city} · {v.reviews_count} reviews</p>
        <div className="mt-2 flex flex-wrap gap-1">{v.tags.slice(0, 3).map((t) => <span key={t} className="rounded-md bg-ivory-200 px-2 py-0.5 caption-5 text-plum-900">{t}</span>)}</div>
        <div className="mt-auto flex items-end justify-between gap-2 pt-4">
          <p className="caption-2 text-muted">From <span className="body-4 tabular text-plum-950">{formatINR(v.min_price)}</span> {unitLabel(v.price_unit)}</p>
          <CompareToggle vendorId={v.id} name={v.name} />
        </div>
      </div>
    </Card>
  );
}
