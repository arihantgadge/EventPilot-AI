import { notFound } from "next/navigation";
import { CalendarBlank, MapPin, Users } from "@phosphor-icons/react/dist/ssr";
import { EventSubnav } from "@/components/events/EventClient";
import { STATUS_TONE } from "@/components/events/EventCard";
import { Badge } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { formatDateLong, formatINR } from "@/lib/format";
import { getEvent } from "@/lib/repo/events";

export default async function EventLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const user = await requireUser("organizer");
  const id = Number((await params).id);
  const ev = Number.isInteger(id) ? getEvent(id) : null;
  if (!ev || (ev.organizer_id !== user.id && user.role !== "admin")) notFound();
  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-6">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="heading-4 text-plum-950">{ev.title}</h1>
          <Badge tone={STATUS_TONE[ev.status]}>{ev.status}</Badge>
          <Badge>Version {ev.current_version}</Badge>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 body-6 text-muted">
          <span className="flex items-center gap-1"><CalendarBlank size={16} /> {formatDateLong(ev.date)}</span>
          <span className="flex items-center gap-1"><MapPin size={16} /> {ev.city}</span>
          <span className="flex items-center gap-1"><Users size={16} /> {ev.guest_count} guests</span>
          <span>Budget {formatINR(ev.budget)}</span>
        </div>
      </div>
      <EventSubnav eventId={ev.id} />
      <div className="pt-6">{children}</div>
    </div>
  );
}
