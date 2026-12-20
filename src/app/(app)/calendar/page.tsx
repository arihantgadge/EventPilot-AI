import type { Metadata } from "next";
import Link from "next/link";
import { CaretLeft, CaretRight } from "@phosphor-icons/react/dist/ssr";
import { Badge, Card, CardHeader, cn, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { monthMatrix, today } from "@/lib/dates";
import { formatDateLong, formatTime } from "@/lib/format";

export const metadata: Metadata = { title: "Event calendar" };

interface Item { date: string; kind: "event" | "task" | "prep"; title: string; time: string | null; eventId: number; eventTitle: string; conflict: string | null }

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ month?: string; day?: string }> }) {
  const user = await requireUser("organizer");
  const sp = await searchParams;
  const now = today();
  const [y, m] = (sp.month && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : now.slice(0, 7)).split("-").map(Number);
  const weeks = monthMatrix(y, m - 1);
  const start = weeks[0][0], end = weeks[5][6];
  const events = all<{ id: number; title: string; date: string; start_time: string; status: string }>("SELECT id, title, date, start_time, status FROM events WHERE organizer_id = ? AND date BETWEEN ? AND ?", user.id, start, end);
  const tasks = all<{ event_id: number; title: string; phase: string; starts_at: string; conflict: string | null; event_title: string }>(
    `SELECT t.event_id, t.title, t.phase, t.starts_at, t.conflict, e.title AS event_title FROM schedule_tasks t JOIN events e ON e.id = t.event_id
     WHERE e.organizer_id = ? AND substr(t.starts_at, 1, 10) BETWEEN ? AND ? ORDER BY t.starts_at`, user.id, start, end);
  const items: Item[] = [
    ...events.map((e) => ({ date: e.date, kind: "event" as const, title: e.title, time: e.start_time, eventId: e.id, eventTitle: e.title, conflict: null })),
    ...tasks.filter((t) => t.phase !== "program").map((t) => ({ date: t.starts_at.slice(0, 10), kind: t.phase === "preparation" ? "prep" as const : "task" as const, title: t.title, time: t.starts_at.slice(11, 16), eventId: t.event_id, eventTitle: t.event_title, conflict: t.conflict })),
  ];
  const byDay = new Map<string, Item[]>();
  for (const it of items) byDay.set(it.date, [...(byDay.get(it.date) ?? []), it]);
  const selected = sp.day && /^\d{4}-\d{2}-\d{2}$/.test(sp.day) ? sp.day : null;
  const monthStr = (yy: number, mm: number) => { const d = new Date(yy, mm - 1, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
  const label = new Date(y, m - 1, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
  const upcoming = items.filter((i) => i.date >= now).sort((a, b) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? ""))).slice(0, 10);
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Event calendar" subtitle="Events, vendor setup slots and preparation milestones from every plan." />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-4">
        <Card className="overflow-hidden xl:col-span-3">
          <div className="flex items-center justify-between border-b border-line px-6 py-4">
            <h2 className="heading-6 text-plum-950">{label}</h2>
            <div className="flex gap-1">
              <Link href={`/calendar?month=${monthStr(y, m - 1)}`} className="rounded-lg p-2 hover:bg-ivory-200" aria-label="Previous month"><CaretLeft size={18} /></Link>
              <Link href="/calendar" className="rounded-lg px-3 py-2 button-sm hover:bg-ivory-200">Today</Link>
              <Link href={`/calendar?month=${monthStr(y, m + 1)}`} className="rounded-lg p-2 hover:bg-ivory-200" aria-label="Next month"><CaretRight size={18} /></Link>
            </div>
          </div>
          <div className="grid grid-cols-7 border-b border-line bg-ivory-200 caption-3 uppercase tracking-wide text-muted">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="px-2 py-2 text-center">{d}</div>)}</div>
          <div className="grid grid-cols-7 [&>*]:min-w-0">
            {weeks.flat().map((d) => {
              const inMonth = Number(d.slice(5, 7)) === m;
              const list = byDay.get(d) ?? [];
              return (
                <Link key={d} href={`/calendar?month=${monthStr(y, m)}&day=${d}`} className={cn("min-h-24 border-b border-r border-line p-1 transition-colors duration-300 ease-expo hover:bg-plum-50 sm:min-h-28 sm:p-2", !inMonth && "bg-ivory-200/50 text-muted", selected === d && "bg-plum-50 ring-2 ring-inset ring-plum-300")} aria-label={`${formatDateLong(d)}, ${list.length} items`}>
                  <span className={cn("inline-flex size-6 items-center justify-center rounded-full caption-3", d === now && "bg-marigold-500 text-plum-950")}>{Number(d.slice(8))}</span>
                  <div className="mt-1 space-y-1">
                    {list.slice(0, 3).map((it, i) => (
                      <span key={i} className={cn("block truncate rounded px-1 py-0.5 caption-5", it.kind === "event" ? "bg-plum-800 text-ivory-50" : it.conflict ? "bg-bad-bg text-bad" : it.kind === "prep" ? "bg-marigold-100 text-marigold-700" : "bg-plum-100 text-plum-800")}>{it.kind === "event" ? it.title : it.title}</span>
                    ))}
                    {list.length > 3 && <span className="block caption-5 text-muted">+{list.length - 3} more</span>}
                  </div>
                </Link>
              );
            })}
          </div>
        </Card>
        <div className="space-y-6">
          {selected && (
            <Card>
              <CardHeader title={formatDateLong(selected)} />
              <ul className="space-y-2 px-6 pb-6 pt-3">
                {(byDay.get(selected) ?? []).length === 0 && <li className="caption-2 text-muted">Nothing scheduled.</li>}
                {(byDay.get(selected) ?? []).sort((a, b) => (a.time ?? "").localeCompare(b.time ?? "")).map((it, i) => (
                  <li key={i}><Link href={`/events/${it.eventId}${it.kind === "event" ? "" : "#timeline"}`} className="block rounded-xl border border-line bg-white px-3 py-2 hover:bg-plum-50"><p className="title-4 text-plum-950">{it.title}</p><p className="caption-5 text-muted">{it.time ? formatTime(it.time) : ""} · {it.eventTitle}{it.conflict ? ` · ${it.conflict}` : ""}</p></Link></li>
                ))}
              </ul>
            </Card>
          )}
          <Card>
            <CardHeader title="Coming up" />
            <ul className="space-y-2 px-6 pb-6 pt-3">
              {upcoming.length === 0 && <li className="caption-2 text-muted">No upcoming items this month.</li>}
              {upcoming.map((it, i) => (
                <li key={i} className="flex gap-3">
                  <span className="w-12 shrink-0 caption-3 tabular text-plum-500">{it.date.slice(8)}/{it.date.slice(5, 7)}</span>
                  <div className="min-w-0"><p className="title-4 truncate text-plum-950">{it.title}</p><p className="caption-5 text-muted">{it.kind === "event" ? <Badge tone="plum">Event</Badge> : it.eventTitle}</p></div>
                </li>
              ))}
            </ul>
          </Card>
          <div className="flex flex-wrap gap-2 caption-4">
            <span className="flex items-center gap-1"><span className="size-3 rounded bg-plum-800" /> Event</span>
            <span className="flex items-center gap-1"><span className="size-3 rounded bg-plum-100" /> Vendor setup</span>
            <span className="flex items-center gap-1"><span className="size-3 rounded bg-marigold-100" /> Preparation</span>
            <span className="flex items-center gap-1"><span className="size-3 rounded bg-bad-bg" /> Conflict</span>
          </div>
        </div>
      </div>
    </div>
  );
}
