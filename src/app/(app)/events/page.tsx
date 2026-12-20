import type { Metadata } from "next";
import { Sparkle } from "@phosphor-icons/react/dist/ssr";
import { EventCard } from "@/components/events/EventCard";
import { EmptyState, LinkButton, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { today } from "@/lib/dates";
import { listEventsForUser } from "@/lib/repo/events";
import { eventOverview } from "@/lib/repo/overview";

export const metadata: Metadata = { title: "My events" };

export default async function EventsPage() {
  const user = await requireUser("organizer");
  const events = listEventsForUser(user.id).map(eventOverview);
  const upcoming = events.filter((o) => o.event.date >= today());
  const past = events.filter((o) => o.event.date < today());
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="My events" subtitle="Every event keeps its full plan history, bookings, guests and expenses." actions={<LinkButton href="/planner"><Sparkle size={18} weight="fill" /> New event</LinkButton>} />
      {events.length === 0 ? (
        <EmptyState icon={<Sparkle size={22} />} title="No events yet" body="Start with one sentence on the AI planner." action={<LinkButton href="/planner">Plan an event</LinkButton>} />
      ) : (
        <div className="space-y-8">
          <section><h2 className="heading-6 mb-4 text-plum-950">Upcoming</h2><div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{upcoming.map((o) => <EventCard key={o.event.id} o={o} />)}</div></section>
          {past.length > 0 && <section><h2 className="heading-6 mb-4 text-plum-950">Past</h2><div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{past.map((o) => <EventCard key={o.event.id} o={o} />)}</div></section>}
        </div>
      )}
    </div>
  );
}
