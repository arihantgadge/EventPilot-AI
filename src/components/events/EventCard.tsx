import Link from "next/link";
import { CalendarBlank, MapPin, Users, WarningCircle } from "@phosphor-icons/react/dist/ssr";
import { formatDate, formatINR } from "@/lib/format";
import type { eventOverview } from "@/lib/repo/overview";
import { Badge, Card, Progress } from "../ui";

export const STATUS_TONE = { planning: "neutral", planned: "plum", booked: "good", completed: "neutral", cancelled: "bad" } as const;

export function EventCard({ o }: { o: ReturnType<typeof eventOverview> }) {
  const ev = o.event;
  const spend = o.committed || o.planned;
  return (
    <Card className="flex flex-col p-6 transition-transform duration-500 ease-expo hover:-translate-y-0.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href={`/events/${ev.id}`} className="title-2 text-plum-950 hover:underline">{ev.title}</Link>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 caption-2 text-muted">
            <span className="flex items-center gap-1"><CalendarBlank size={14} /> {formatDate(ev.date)}</span>
            <span className="flex items-center gap-1"><MapPin size={14} /> {ev.city}</span>
            <span className="flex items-center gap-1"><Users size={14} /> {ev.guest_count}</span>
          </div>
        </div>
        <Badge tone={STATUS_TONE[ev.status]}>{ev.status}</Badge>
      </div>
      <div className="mt-6">
        <div className="mb-2 flex items-baseline justify-between caption-2">
          <span className="text-muted">{o.committed ? "Booked" : "Planned"} {formatINR(spend)}</span>
          <span className="tabular text-plum-900">of {formatINR(ev.budget)}</span>
        </div>
        <Progress value={spend} max={ev.budget} tone={spend > ev.budget ? "bad" : o.committed ? "good" : "plum"} label={`${Math.round((spend / ev.budget) * 100)}% of budget`} />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2 caption-4 text-muted">
        <span>{o.daysLeft >= 0 ? `${o.daysLeft} days to go` : "Past event"}</span>
        <span aria-hidden="true">·</span>
        <span>{o.guests.total} guests invited</span>
        {o.approvals.length > 0 && <Badge tone="bad"><WarningCircle size={12} weight="fill" /> {o.approvals.length} approval needed</Badge>}
        {o.conflicts.some((c) => c.severity === "high") && <Badge tone="warn">Schedule conflict</Badge>}
      </div>
    </Card>
  );
}
