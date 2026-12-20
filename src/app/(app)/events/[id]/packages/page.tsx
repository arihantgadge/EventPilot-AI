import { notFound } from "next/navigation";
import { RefineBox } from "@/components/plan/PlanClient";
import { OptionList, PackageCard } from "@/components/plan/PlanSections";
import { Card, CardHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { formatINR } from "@/lib/format";
import { getEventForUser, latestVersion } from "@/lib/repo/events";
import { CATEGORY_LABELS } from "@/lib/types";

export default async function PackagesPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("organizer");
  const id = Number((await params).id);
  let ev;
  try { ev = getEventForUser(id, user); } catch { notFound(); }
  const plan = latestVersion(id)?.plan;
  if (!plan) notFound();
  const cats = plan.requirements.services;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {plan.packages.map((p) => <PackageCard key={p.tier} pkg={p} budget={ev.budget} recommended={p.tier === plan.recommendedTier} selected={ev.selected_tier === p.tier} eventId={id} />)}
      </div>
      <Card className="overflow-x-auto p-6">
        <CardHeader title="Side by side" subtitle="Every figure is the exact quantity × unit price from vendor listings" flush className="mb-4" />
        <table className="w-full min-w-[640px] text-left">
          <thead><tr className="caption-3 uppercase tracking-wide text-muted"><th className="py-2 pr-4">Category</th>{plan.packages.map((p) => <th key={p.tier} className="py-2 pr-4">{p.label}</th>)}</tr></thead>
          <tbody className="divide-y divide-line">
            {cats.map((c) => (
              <tr key={c} className="align-top body-6">
                <td className="py-3 pr-4 title-4">{CATEGORY_LABELS[c]}</td>
                {plan.packages.map((p) => { const i = p.items.find((x) => x.category === c); return <td key={p.tier} className="py-3 pr-4">{i ? <><span className="block">{i.vendorName}</span><span className="caption-5 text-muted">{formatINR(i.cost)} · quality {Math.round(i.quality * 100)}</span></> : <span className="text-muted">Not available</span>}</td>; })}
              </tr>
            ))}
            <tr className="body-4"><td className="py-3 pr-4">Total</td>{plan.packages.map((p) => <td key={p.tier} className="py-3 pr-4 tabular">{formatINR(p.total)}</td>)}</tr>
          </tbody>
        </table>
      </Card>
      <Card className="p-6"><h2 className="heading-6 mb-3 text-plum-950">Adjust and regenerate</h2><RefineBox eventId={id} /></Card>
      <Card className="p-6"><CardHeader title="Every shortlisted option" subtitle="What each agent considered, with the facts behind its score" flush className="mb-4" /><OptionList plan={plan} /></Card>
    </div>
  );
}
