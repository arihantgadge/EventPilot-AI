import type { Metadata } from "next";
import { Suspense } from "react";
import { Storefront } from "@phosphor-icons/react/dist/ssr";
import { CompareTray, MarketFilters } from "@/components/market/MarketClient";
import { ListingCard } from "@/components/market/ListingCard";
import { VendorCard } from "@/components/market/VendorCard";
import { EmptyState, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { checkAvailability, listListings, listVendors } from "@/lib/repo/catalog";
import { CATEGORIES, CATEGORY_LABELS, type Category } from "@/lib/types";

export const metadata: Metadata = { title: "Vendor marketplace" };

export default async function MarketplacePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireUser();
  const sp = await searchParams;
  const category = CATEGORIES.includes(sp.category as Category) ? (sp.category as Category) : undefined;
  const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : undefined;
  const vendors = listVendors({ category, city: sp.city, q: sp.q, sort: sp.sort === "price" ? "price" : sp.sort === "reviews" ? "reviews" : "rating" }).map((v) => {
    if (!date) return v;
    const ls = listListings({ vendorId: v.id });
    const avail = ls.map((l) => checkAvailability(l, date));
    return { ...v, availability: avail.some((a) => a.available) ? { available: true, reason: null } : { available: false, reason: avail[0]?.reason ?? "Unavailable" } };
  });
  const quick = listListings({ category, city: sp.city, q: sp.q, sort: "rating", limit: 10 });
  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <PageHeader eyebrow="Marketplace" title="Book trusted vendors in minutes" subtitle="Compare venues, caterers, decorators and rental partners with live prices, stock and availability." />
      <Suspense><MarketFilters /></Suspense>
      {quick.length > 0 && (
        <section>
          <h2 className="heading-6 mb-4 text-plum-950">{category ? `Popular ${CATEGORY_LABELS[category].toLowerCase()} picks` : "Popular right now"}</h2>
          <div className="scrollbar-thin -mx-4 flex gap-4 overflow-x-auto px-4 pb-2">
            {quick.map((l) => <div key={l.id} className="w-56 shrink-0"><ListingCard l={l} availability={date ? checkAvailability(l, date) : null} /></div>)}
          </div>
        </section>
      )}
      <section>
        <h2 className="heading-6 mb-4 text-plum-950">{vendors.length} vendor{vendors.length === 1 ? "" : "s"}{category ? ` in ${CATEGORY_LABELS[category].toLowerCase()}` : ""}{sp.city ? ` · ${sp.city}` : ""}</h2>
        {vendors.length === 0 ? <EmptyState icon={<Storefront size={22} />} title="No vendors match" body="Try another city, clear the search, or pick a different category." /> : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{vendors.map((v) => <VendorCard key={v.id} v={v} />)}</div>
        )}
      </section>
      <CompareTray />
    </div>
  );
}
