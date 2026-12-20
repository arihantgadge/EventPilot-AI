import type { Metadata } from "next";
import { Suspense } from "react";
import { SpeakerHifi } from "@phosphor-icons/react/dist/ssr";
import { CompareTray, MarketFilters } from "@/components/market/MarketClient";
import { ListingCard } from "@/components/market/ListingCard";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { checkAvailability, listListings } from "@/lib/repo/catalog";
import { CATEGORY_LABELS, type Category } from "@/lib/types";

export const metadata: Metadata = { title: "Rentals" };

const RENTAL_CATS: Category[] = ["sound", "lighting", "av", "furniture"];

export default async function RentalsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireUser();
  const sp = await searchParams;
  const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : undefined;
  const items = listListings({ kind: "rental", city: sp.city, q: sp.q, sort: sp.sort === "price" ? "price_asc" : "rating" });
  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <PageHeader eyebrow="Library of things" title="Rent equipment instead of buying it" subtitle="Speakers, microphones, lights, projectors, cameras and furniture by the day. Deposits are refunded when items come back." />
      <div className="grid gap-4 sm:grid-cols-3">
        {[["Pick a date", "Stock is checked against every confirmed booking on that day."], ["Pay rent and a deposit", "Rent counts against your budget; deposits are held and refunded."], ["Return next morning", "Pickup and return slots are added to your event timeline."]].map(([t, b]) => (
          <Card key={t} className="p-4"><p className="title-4 text-plum-950">{t}</p><p className="caption-2 mt-1 text-muted">{b}</p></Card>
        ))}
      </div>
      <Suspense><MarketFilters showCategory={false} /></Suspense>
      {items.length === 0 ? <EmptyState icon={<SpeakerHifi size={22} />} title="No rentals match" body="Clear the search or try another city." /> : RENTAL_CATS.map((cat) => {
        const list = items.filter((l) => l.category === cat);
        if (list.length === 0) return null;
        return (
          <section key={cat}>
            <h2 className="heading-6 mb-4 text-plum-950">{CATEGORY_LABELS[cat]}</h2>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">{list.map((l) => <ListingCard key={l.id} l={l} availability={date ? checkAvailability(l, date) : null} />)}</div>
          </section>
        );
      })}
      <CompareTray />
    </div>
  );
}
