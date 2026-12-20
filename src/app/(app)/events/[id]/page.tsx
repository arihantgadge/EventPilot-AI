import Link from "next/link";
import { notFound } from "next/navigation";
import { ApprovalCard, MonitorControls, RestoreButton } from "@/components/events/EventClient";
import { RefineBox } from "@/components/plan/PlanClient";
import { MonitoringList, RequirementsSummary, ScheduleView, ThemeCard } from "@/components/plan/PlanSections";
import { Badge, Card, CardHeader, EmptyState, LinkButton, Progress } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { formatINR, relativeTime } from "@/lib/format";
import { getEventForUser, listVersions, memoryEntries } from "@/lib/repo/events";
import { eventOverview } from "@/lib/repo/overview";
import { CATEGORY_LABELS } from "@/lib/types";

export default async function EventOverviewPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("organizer");
  const id = Number((await params).id);
  let ev;
  try { ev = getEventForUser(id, user); } catch { notFound(); }
  const o = eventOverview(ev);
  const versions = listVersions(id);
  const memory = memoryEntries(id);
  const confirmed = o.bookings.filter((b) => b.status === "confirmed");
  const cancellable = [...new Map(confirmed.map((b) => [b.category, { category: b.category, vendor: b.vendor_name }])).values()];
  if (!o.plan) return <EmptyState title="No plan yet" body="This event has no plan version. Run the AI planner." action={<LinkButton href="/planner">Open planner</LinkButton>} />;

  return (
    <div className="space-y-6">
      {o.approvals.length > 0 && (
        <section id="approvals" className="space-y-4 scroll-mt-24">
          {o.approvals.map((a) => <ApprovalCard key={a.id} id={a.id} title={a.title} payload={a.payload as never} />)}
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="p-6 lg:col-span-2">
          <h2 className="heading-6 text-plum-950">Plan summary</h2>
          <p className="body-6 mt-2 text-plum-900">{o.plan.summary}</p>
          <div className="mt-6"><RequirementsSummary req={o.plan.requirements} /></div>
        </Card>
        <Card className="p-6">
          <h2 className="heading-6 text-plum-950">Money</h2>
          <dl className="mt-4 space-y-3">
            <div className="flex justify-between body-6"><dt className="text-muted">Budget</dt><dd className="tabular">{formatINR(ev.budget)}</dd></div>
            <div className="flex justify-between body-6"><dt className="text-muted">Selected package</dt><dd className="tabular">{formatINR(o.planned)}</dd></div>
            <div className="flex justify-between body-6"><dt className="text-muted">Booked and paid</dt><dd className="tabular">{formatINR(o.committed)}</dd></div>
            <div className="flex justify-between body-4"><dt>Remaining</dt><dd className="tabular">{formatINR(ev.budget - (o.committed || o.planned))}</dd></div>
          </dl>
          <div className="mt-4"><Progress value={o.committed || o.planned} max={ev.budget} tone={(o.committed || o.planned) > ev.budget ? "bad" : "marigold"} label="Budget used" /></div>
          <div className="mt-4 flex flex-wrap gap-2">
            <LinkButton href={`/events/${id}/budget`} size="sm" variant="secondary">Budget analytics</LinkButton>
            {ev.status !== "booked" && <LinkButton href={`/events/${id}/packages`} size="sm">Choose a package</LinkButton>}
          </div>
        </Card>
      </div>

      <Card className="p-6">
        <CardHeader title="Bookings and monitoring" subtitle="The Monitoring Agent watches cancellations, stock and price changes. Replacements always wait for your approval." flush />
        {o.bookings.length === 0 ? (
          <p className="body-6 mt-4 text-muted">Nothing booked yet. Choose a package and check out to confirm vendors.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left">
              <thead><tr className="caption-3 uppercase tracking-wide text-muted"><th className="py-2 pr-4">Category</th><th className="py-2 pr-4">Vendor</th><th className="py-2 pr-4">Item</th><th className="py-2 pr-4 text-right">Amount</th><th className="py-2">Status</th></tr></thead>
              <tbody className="divide-y divide-line">
                {o.bookings.map((b) => (
                  <tr key={b.id} className="body-6">
                    <td className="py-2 pr-4">{CATEGORY_LABELS[b.category as keyof typeof CATEGORY_LABELS] ?? b.category}</td>
                    <td className="py-2 pr-4"><Link href={`/vendors/${b.vendor_slug}`} className="hover:underline">{b.vendor_name}</Link></td>
                    <td className="py-2 pr-4">{b.quantity} × {b.title}</td>
                    <td className="py-2 pr-4 text-right tabular">{formatINR(b.line_total)}</td>
                    <td className="py-2"><Badge tone={b.status === "confirmed" ? "good" : b.status === "cancelled_by_vendor" ? "bad" : "neutral"}>{b.status.replaceAll("_", " ")}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-6"><MonitorControls eventId={id} cancellable={cancellable} /></div>
        <div className="mt-6 border-t border-line pt-6"><MonitoringList checks={o.plan.monitoring} backups={o.plan.contingencyPlans} /></div>
      </Card>

      <Card className="p-6">
        <h2 className="heading-6 mb-3 text-plum-950">Change requirements by conversation</h2>
        <RefineBox eventId={id} />
      </Card>

      <Card id="timeline" className="scroll-mt-24 p-6">
        <CardHeader title="Timeline and responsibilities" subtitle="Built by the Scheduling Agent from vendor setup times, venue access and curfew rules" flush className="mb-4" />
        <ScheduleView tasks={o.plan.schedule.tasks} conflicts={o.plan.schedule.conflicts} />
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <CardHeader title="Version history" subtitle="Every change is a new version; nothing is overwritten" flush />
          <ol className="mt-4 space-y-3">
            {versions.map((v) => (
              <li key={v.id} className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-line bg-white px-4 py-3">
                <div className="min-w-0">
                  <p className="title-4 text-plum-950">Version {v.version} {v.version === ev.current_version && <Badge tone="plum">Current</Badge>}</p>
                  <p className="caption-2 text-plum-900">{v.change_summary}</p>
                  <p className="caption-5 text-muted">{v.trigger} · {relativeTime(v.created_at)} · {v.requirements.guestCount} guests · {formatINR(v.total_cost)}</p>
                </div>
                {v.version !== ev.current_version && <RestoreButton eventId={id} version={v.version} />}
              </li>
            ))}
          </ol>
        </Card>
        <div className="space-y-6">
          {o.plan.theme && <Card className="p-6"><CardHeader title="Decoration theme" flush className="mb-4" /><ThemeCard theme={o.plan.theme} /></Card>}
          <Card className="p-6">
            <CardHeader title="Shared event memory" subtitle="Facts every agent reads and writes" flush />
            <dl className="mt-4 space-y-2">
              {memory.filter((m) => m.key !== "event.requirements").map((m) => (
                <div key={m.key} className="grid grid-cols-3 gap-2 caption-2">
                  <dt className="break-all font-mono text-plum-600">{m.key}</dt>
                  <dd className="col-span-2 break-words text-plum-900">{typeof m.value === "object" ? JSON.stringify(m.value).slice(0, 160) : String(m.value)} <span className="text-muted">({m.source})</span></dd>
                </div>
              ))}
            </dl>
          </Card>
        </div>
      </div>
    </div>
  );
}
