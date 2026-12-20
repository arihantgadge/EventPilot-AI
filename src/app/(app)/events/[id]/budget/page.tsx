import { notFound } from "next/navigation";
import { AllocationChart, VersionChart } from "@/components/charts/BudgetCharts";
import { Card, CardHeader, Progress, Stat } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { formatINR } from "@/lib/format";
import { getEventForUser } from "@/lib/repo/events";
import { eventOverview } from "@/lib/repo/overview";
import { CATEGORY_LABELS, type Category } from "@/lib/types";

export default async function BudgetPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("organizer");
  const id = Number((await params).id);
  let ev;
  try { ev = getEventForUser(id, user); } catch { notFound(); }
  const o = eventOverview(ev);
  const plan = o.plan;
  if (!plan) notFound();
  const pkg = o.pkg;
  const booked = new Map<string, number>();
  for (const b of o.bookings.filter((x) => x.status === "confirmed")) booked.set(b.category, (booked.get(b.category) ?? 0) + b.line_total);
  const rows = plan.allocation.map((a) => ({ label: CATEGORY_LABELS[a.category], category: a.category, allocated: a.allocated, planned: pkg?.items.find((i) => i.category === a.category)?.cost ?? 0, booked: booked.get(a.category) ?? 0 }));
  const versions = all<{ version: number; total_cost: number; change_summary: string }>("SELECT version, total_cost, change_summary FROM event_versions WHERE event_id = ? ORDER BY version", id);
  const savings = all<{ vendor_name: string; amount: number; final_amount: number }>("SELECT vendor_name, amount, final_amount FROM quotations WHERE event_id = ? AND status = 'accepted' AND final_amount IS NOT NULL", id);
  const negotiated = savings.reduce((s, q) => s + (q.amount - q.final_amount), 0);
  const spend = o.committed || o.planned;
  const deposits = o.bookings.filter((b) => b.status === "confirmed").reduce((s, b) => s + b.deposit, 0);
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Budget" value={formatINR(ev.budget)} hint={`Contingency reserve ${formatINR(plan.contingency)}`} />
        <Stat label={o.committed ? "Booked" : "Planned"} value={formatINR(spend)} hint={`${Math.round((spend / ev.budget) * 100)}% of budget`} tone={spend > ev.budget ? "bad" : undefined} />
        <Stat label="Remaining" value={formatINR(ev.budget - spend)} tone={ev.budget - spend < 0 ? "bad" : "good"} hint={ev.budget - spend < plan.contingency ? "Contingency partly used" : "Contingency intact"} />
        <Stat label="Negotiated savings" value={formatINR(negotiated)} hint={negotiated ? `${savings.length} deal(s) closed, added back to contingency` : "Open quotations to negotiate"} tone={negotiated ? "good" : undefined} />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <Card className="p-6 lg:col-span-3">
          <CardHeader title="Allocated versus planned" subtitle="The Budget Agent's initial split compared with the optimised package" flush className="mb-2" />
          <AllocationChart rows={rows.map(({ label, allocated, planned }) => ({ label, allocated, planned }))} />
        </Card>
        <Card className="p-6 lg:col-span-2">
          <CardHeader title="Automatic redistribution" subtitle="Where the optimiser moved money and why" flush className="mb-4" />
          <ul className="space-y-3">
            {plan.redistribution.map((r) => (
              <li key={r.category}>
                <div className="flex justify-between caption-2"><span className="title-4 text-plum-950">{CATEGORY_LABELS[r.category as Category]}</span><span className={`tabular ${r.delta > 0 ? "text-bad" : "text-good"}`}>{r.delta >= 0 ? "+" : "−"}{formatINR(Math.abs(r.delta))}</span></div>
                <p className="caption-5 text-muted">{r.delta < 0 ? `Freed ${formatINR(-r.delta)} by choosing a cheaper option of good quality` : r.delta > 0 ? `Received ${formatINR(r.delta)} because higher quality here raised the overall score most per rupee` : "On allocation"}</p>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <Card className="p-6">
        <CardHeader title="Category tracker" subtitle="Marigold bars received redistributed funds; red appears only if the event as a whole is over budget" flush className="mb-4" />
        <div className="space-y-4">
          {rows.map((r) => (
            <div key={r.category}>
              <div className="mb-1 flex flex-wrap justify-between gap-2 caption-2"><span className="title-4 text-plum-950">{r.label}</span><span className="tabular text-muted">{formatINR(r.booked || r.planned)} of {formatINR(r.allocated)} allocated {r.booked ? "(booked)" : "(planned)"}</span></div>
              <Progress value={r.booked || r.planned} max={Math.max(r.allocated, 1)} tone={spend > ev.budget && (r.booked || r.planned) > r.allocated ? "bad" : (r.booked || r.planned) > r.allocated ? "marigold" : r.booked ? "good" : "plum"} label={`${r.label} spend`} />
            </div>
          ))}
        </div>
        {deposits > 0 && <p className="caption-2 mt-4 text-muted">Refundable rental deposits held: {formatINR(deposits)}. These are returned after the event and are not counted against the budget.</p>}
      </Card>
      {versions.length > 1 && (
        <Card className="p-6">
          <CardHeader title="Cost across versions" subtitle={versions.map((v) => `v${v.version}: ${v.change_summary}`).slice(-3).join(" · ")} flush className="mb-2" />
          <VersionChart points={versions.map((v) => ({ label: `v${v.version}`, total: v.total_cost }))} budget={ev.budget} />
        </Card>
      )}
    </div>
  );
}
