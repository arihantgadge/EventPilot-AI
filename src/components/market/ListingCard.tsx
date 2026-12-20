import Link from "next/link";
import { formatINR, unitLabel } from "@/lib/format";
import type { Listing } from "@/lib/repo/catalog";
import { Badge, Card, Stars } from "../ui";
import { EventImage } from "../ui/client";
import { AddToCart } from "./MarketClient";

export function ListingCard({ l, availability }: { l: Listing; availability?: { available: boolean; reason: string | null; remaining: number | null } | null }) {
  return (
    <Card className="flex flex-col overflow-hidden">
      <Link href={`/listings/${l.id}`} className="relative block aspect-square overflow-hidden" aria-label={`View ${l.title}`}>
        <EventImage src={l.image} alt={l.title} className="h-full w-full" />
        {l.deposit > 0 && <span className="absolute left-2 top-2"><Badge tone="marigold">Deposit {formatINR(l.deposit)}</Badge></span>}
        {availability && !availability.available && <span className="absolute inset-x-2 bottom-2"><Badge tone="bad">{availability.reason}</Badge></span>}
      </Link>
      <div className="flex flex-1 flex-col p-3">
        <Link href={`/listings/${l.id}`} className="title-4 line-clamp-2 text-plum-950 hover:underline">{l.title}</Link>
        <p className="caption-5 mt-0.5 text-muted">{l.vendor_name} · {l.vendor_area}</p>
        <div className="mt-1"><Stars rating={l.vendor_rating} size="xs" /></div>
        <p className="mt-2 body-4 tabular text-plum-950">{formatINR(l.price)} <span className="caption-5 text-muted">{unitLabel(l.unit)}</span></p>
        {l.stock != null && <p className="caption-5 text-muted">{availability?.remaining != null ? `${availability.remaining} of ${l.stock} free on date` : `${l.stock} in stock`}{l.min_qty > 1 ? ` · min ${l.min_qty}` : ""}</p>}
        {l.stock == null && l.min_qty > 1 && <p className="caption-5 text-muted">Minimum {l.min_qty}</p>}
        <div className="mt-auto pt-3"><AddToCart listingId={l.id} title={l.title} minQty={l.min_qty} stock={l.stock} unit={l.unit} /></div>
      </div>
    </Card>
  );
}
