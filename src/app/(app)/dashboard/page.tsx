import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Brain, Sparkle, WarningCircle } from "@phosphor-icons/react/dist/ssr";
import { EventCard } from "@/components/events/EventCard";
import { Card, CardHeader, EmptyState, LinkButton, PageHeader, Stat } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { formatINR, relativeTime } from "@/lib/format";
import { organizerSummary } from "@/lib/repo/overview";
import { listNotifications } from "@/lib/repo/notifications";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const user = await requireUser();
  if (user.role === "vendor") redirect("/vendor");
  const s = organizerSummary(user.id);
  const notes = listNotifications(user.id, { limit: 5 });
  const approvals = s.overviews.flatMap((o) => o.approvals.map((a) => ({ ...a, eventId: o.event.id, eventTitle: o.event.title })));
  const first = user.name.split(" ")[0];
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        eyebrow="Organizer dashboard"
        title={`Good to see you, ${first}`}
        subtitle={s.totals.upcoming ? `${s.totals.upcoming} upcoming event${s.totals.upcoming === 1 ? "" : "s"}. Here is where money, guests and vendors stand.` : "Plan your first event in one sentence."}
        actions={<LinkButton href="/planner"><Sparkle size={18} weight="fill" /> Plan a new event</LinkButton>}
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Upcoming events" value={s.totals.upcoming} hint={`${s.events.length} total`} />
        <Stat label="Budget across events" value={formatINR(s.totals.budget)} hint={`${formatINR(s.totals.planned)} planned`} />
        <Stat label="Booked so far" value={formatINR(s.totals.committed)} hint={s.totals.budget ? `${Math.round((s.totals.committed / s.totals.budget) * 100)}% of budget` : undefined} />
        <Stat label="Needs your approval" value={s.totals.approvals} hint={s.totals.approvals ? "Replacement proposals waiting" : "Nothing pending"} tone={s.totals.approvals ? "bad" : "good"} />
      </div>

      {approvals.length > 0 && (
        <Card className="mt-6 border-bad/30 bg-bad-bg p-6">
          <h2 className="flex items-center gap-2 heading-6 text-bad"><WarningCircle size={22} weight="fill" /> Approvals waiting</h2>
          <ul className="mt-3 space-y-2">
            {approvals.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-3">
                <span className="body-5 text-plum-950">{a.title} <span className="text-muted">· {a.eventTitle}</span></span>
                <LinkButton href={`/events/${a.eventId}#approvals`} size="sm" variant="plum">Review <ArrowRight size={14} /></LinkButton>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <section className="mt-8">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="heading-6 text-plum-950">Upcoming events</h2>
          <Link href="/events" className="button-sm text-plum-700 hover:underline">All events</Link>
        </div>
        {s.overviews.length === 0 ? (
          <EmptyState icon={<Sparkle size={22} />} title="No upcoming events" body="Describe an event on the AI planner and get three bookable packages in under a minute." action={<LinkButton href="/planner">Open the AI planner</LinkButton>} />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{s.overviews.map((o) => <EventCard key={o.event.id} o={o} />)}</div>
        )}
      </section>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Recent agent activity" subtitle="What the agents concluded on your events" />
          <ul className="divide-y divide-line px-6 pb-4 pt-2">
            {s.recentActivity.length === 0 && <li className="py-6 body-6 text-muted">No agent runs yet.</li>}
            {s.recentActivity.map((a, i) => (
              <li key={i} className="flex gap-3 py-3">
                <Brain size={18} className={a.kind === "warning" ? "mt-0.5 shrink-0 text-marigold-600" : "mt-0.5 shrink-0 text-plum-500"} />
                <div className="min-w-0">
                  <p className="body-6 text-plum-950"><span className="body-4 capitalize">{a.agent}</span>: {a.message}</p>
                  <p className="caption-5 text-muted"><Link href={`/events/${a.event_id}`} className="hover:underline">{a.title}</Link> · {relativeTime(a.created_at)}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardHeader title="Latest notifications" action={<Link href="/notifications" className="button-sm text-plum-700 hover:underline">View all</Link>} />
          <ul className="divide-y divide-line px-6 pb-4 pt-2">
            {notes.map((n) => (
              <li key={n.id} className="py-3">
                <Link href={n.link ?? "/notifications"} className="group block">
                  <p className="title-4 text-plum-950 group-hover:underline">{!n.read && <span className="mr-2 inline-block size-2 rounded-full bg-marigold-500" aria-label="Unread" />}{n.title}</p>
                  <p className="caption-2 line-clamp-2 text-muted">{n.body}</p>
                  <p className="caption-5 mt-1 text-muted">{relativeTime(n.created_at)}</p>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
