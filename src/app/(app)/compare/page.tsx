import type { Metadata } from "next";
import Link from "next/link";
import { Columns } from "@phosphor-icons/react/dist/ssr";
import { Badge, Card, EmptyState, LinkButton, PageHeader, Stars } from "@/components/ui";
import { EventImage } from "@/components/ui/client";
import { requireUser } from "@/lib/auth";
import { formatINR, unitLabel } from "@/lib/format";
import { getVendor, listListings, marketStats } from "@/lib/repo/catalog";
import { CATEGORY_LABELS } from "@/lib/types";

export const metadata: Metadata = { title: "Compare vendors" };

export default async function ComparePage({ searchParams }: { searchParams: Promise<{ ids?: string }> }) {
  await requireUser();
  const ids = ((await searchParams).ids ?? "").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 4);
  const vendors = ids.map((id) => getVendor(id)).filter((v) => v !== null);
  if (vendors.length < 2) {
    return (
      <div className="mx-auto max-w-5xl">
        <PageHeader title="Compare vendors" subtitle="Tick Compare on two to four vendor cards in the marketplace." />
        <EmptyState icon={<Columns size={22} />} title="Pick at least two vendors" body="Comparison shows price, value against the city median, rating, reliability, response time and every package side by side." action={<LinkButton href="/marketplace">Open marketplace</LinkButton>} />
      </div>
    );
  }
  const data = vendors.map((v) => {
    const listings = listListings({ vendorId: v.id });
    const cheapest = [...listings].sort((a, b) => a.price - b.price)[0];
    const stats = cheapest ? marketStats(cheapest.category, v.city, cheapest.unit) : null;
    return { v, listings, cheapest, stats, valueIndex: cheapest && stats ? Math.round((stats.median / cheapest.price) * 100) : null };
  });
  const best = (f: (d: (typeof data)[number]) => number | null, high = true) => {
    const vals = data.map(f).filter((x): x is number => x != null);
    return high ? Math.max(...vals) : Math.min(...vals);
  };
  const rows: { label: string; render: (d: (typeof data)[number]) => React.ReactNode; winner?: (d: (typeof data)[number]) => boolean }[] = [
    { label: "Category", render: (d) => CATEGORY_LABELS[d.v.category] },
    { label: "Location", render: (d) => `${d.v.area}, ${d.v.city}` },
    { label: "Rating", render: (d) => <Stars rating={d.v.rating} />, winner: (d) => d.v.rating === best((x) => x.v.rating) },
    { label: "Reviews", render: (d) => d.v.reviews_count, winner: (d) => d.v.reviews_count === best((x) => x.v.reviews_count) },
    { label: "On time delivery", render: (d) => `${Math.round(d.v.reliability * 100)}%`, winner: (d) => d.v.reliability === best((x) => x.v.reliability) },
    { label: "Response time", render: (d) => `${d.v.response_hours} h`, winner: (d) => d.v.response_hours === best((x) => x.v.response_hours, false) },
    { label: "Starting price", render: (d) => d.cheapest ? `${formatINR(d.cheapest.price)} ${unitLabel(d.cheapest.unit)}` : "n/a", winner: (d) => !!d.cheapest && data.every((x) => x.cheapest?.unit === d.cheapest!.unit) && d.cheapest.price === best((x) => x.cheapest?.price ?? null, false) },
    { label: "Value vs city median", render: (d) => d.valueIndex ? `${d.valueIndex} (100 = median)` : "n/a", winner: (d) => d.valueIndex === best((x) => x.valueIndex) },
    { label: "Listings", render: (d) => d.listings.length },
    { label: "Packages", render: (d) => <ul className="space-y-1">{d.listings.slice(0, 4).map((l) => <li key={l.id} className="caption-2"><Link href={`/listings/${l.id}`} className="hover:underline">{l.title}</Link> · {formatINR(l.price)}</li>)}</ul> },
  ];
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Compare vendors" subtitle="Highlighted cells mark the best value in each row." />
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left">
          <thead>
            <tr>
              <th className="w-44 p-4" />
              {data.map((d) => (
                <th key={d.v.id} className="p-4 align-top">
                  <EventImage src={d.v.image} alt={d.v.name} className="mb-3 aspect-[4/3] w-full rounded-xl" />
                  <Link href={`/vendors/${d.v.slug}`} className="title-3 text-plum-950 hover:underline">{d.v.name}</Link>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => (
              <tr key={r.label}>
                <th scope="row" className="p-4 title-4 text-muted">{r.label}</th>
                {data.map((d) => <td key={d.v.id} className={`p-4 body-6 align-top ${r.winner?.(d) ? "bg-good-bg/60" : ""}`}>{r.render(d)}{r.winner?.(d) && <Badge tone="good" className="ml-2">Best</Badge>}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
