import Link from "next/link";
import { ArrowRight, CalendarBlank, CheckCircle, Clock, CurrencyInr, ForkKnife, MapPin, Users, Warning, WarningOctagon, XCircle } from "@phosphor-icons/react/dist/ssr";
import { formatDateLong, formatINR, formatTime } from "@/lib/format";
import type { EventRequirements, MonitoringCheck, NegotiationOpportunity, Plan, PlanPackage, ScheduleConflict, ScheduleTask, ThemeRecommendation } from "@/lib/types";
import { CATEGORY_LABELS, DIET_LABELS, EVENT_TYPE_LABELS } from "@/lib/types";
import { Badge, Card, cn, Progress, Stars } from "../ui";
import { EventImage } from "../ui/client";
import { SelectPackageButton } from "./PlanClient";
export { DiffView } from "./DiffView";

export function RequirementsSummary({ req, assumptions }: { req: EventRequirements; assumptions?: string[] }) {
  const facts = [
    { icon: CalendarBlank, label: formatDateLong(req.date) },
    { icon: Clock, label: `${formatTime(req.startTime)} · ${req.durationHours} h` },
    { icon: MapPin, label: req.city },
    { icon: Users, label: `${req.guestCount} guests` },
    { icon: CurrencyInr, label: formatINR(req.budget) },
    { icon: ForkKnife, label: DIET_LABELS[req.dietary] },
  ];
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="plum">{EVENT_TYPE_LABELS[req.eventType]}</Badge>
        {req.theme && <Badge tone="marigold">Theme: {req.theme}</Badge>}
        {req.language !== "en" && <Badge>{req.language === "hi" ? "Hindi request" : "Marathi request"}</Badge>}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {facts.map(({ icon: Icon, label }) => (
          <div key={label} className="flex items-center gap-2 body-5 text-plum-900"><Icon size={18} className="shrink-0 text-plum-500" /> {label}</div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {req.services.map((s) => <span key={s} className="rounded-lg border border-line bg-white px-2 py-1 caption-4 text-plum-800">{CATEGORY_LABELS[s]}</span>)}
      </div>
      {assumptions && assumptions.length > 0 && (
        <ul className="mt-4 space-y-1 rounded-xl bg-marigold-100 px-4 py-3">
          {assumptions.map((a) => <li key={a} className="caption-2 text-marigold-700">Assumed: {a}</li>)}
        </ul>
      )}
    </div>
  );
}

export function PackageCard({ pkg, budget, recommended, eventId, selected, compact }: { pkg: PlanPackage; budget: number; recommended: boolean; eventId: number; selected?: boolean; compact?: boolean }) {
  return (
    <Card className={cn("flex flex-col overflow-hidden", recommended && "border-2 border-plum-700 shadow-lg")}>
      <div className={cn("px-6 py-4", recommended ? "bg-plum-800 text-ivory-50" : "bg-ivory-200")}>
        <div className="flex items-center justify-between gap-2">
          <h3 className="title-2">{pkg.label}</h3>
          {selected ? <Badge tone="good">Selected</Badge> : recommended ? <Badge tone="marigold">Best value</Badge> : null}
        </div>
        <p className={cn("heading-5 mt-2 tabular", recommended ? "text-ivory-50" : "text-plum-950")}>{formatINR(pkg.total)}</p>
        <p className={cn("caption-2 mt-1", recommended ? "text-plum-200" : "text-muted")}>
          Quality {pkg.quality}/100 · {pkg.overBy > 0 ? `${formatINR(pkg.overBy)} over budget` : `${formatINR(pkg.headroom)} under budget`}
        </p>
        <div className="mt-3"><Progress value={pkg.total} max={budget} tone={pkg.overBy > 0 ? "bad" : recommended ? "marigold" : "plum"} label={`${pkg.label} uses ${Math.round((pkg.total / budget) * 100)}% of budget`} /></div>
      </div>
      <ul className="flex-1 divide-y divide-line">
        {pkg.items.map((item) => (
          <li key={item.category} className="flex gap-3 px-6 py-3">
            {!compact && <EventImage src={item.image} alt={item.title} className="size-12 shrink-0 rounded-lg" />}
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <p className="caption-3 uppercase tracking-wide text-plum-500">{CATEGORY_LABELS[item.category]}</p>
                <p className="body-4 tabular text-plum-950">{formatINR(item.cost)}</p>
              </div>
              <Link href={`/vendors/${item.vendorSlug}`} className="title-4 text-plum-950 hover:underline">{item.vendorName}</Link>
              <p className="caption-5 text-muted">{item.components.map((c) => `${c.quantity} × ${c.title}`).join(", ")}</p>
            </div>
          </li>
        ))}
      </ul>
      {pkg.deposit > 0 && <p className="border-t border-line px-6 py-2 caption-5 text-muted">Plus refundable rental deposits of {formatINR(pkg.deposit)}</p>}
      <div className="border-t border-line p-4">
        <SelectPackageButton eventId={eventId} tier={pkg.tier} label={pkg.label} recommended={recommended} />
      </div>
    </Card>
  );
}

export function OptionList({ plan }: { plan: Plan }) {
  const rec = plan.packages.find((p) => p.tier === plan.recommendedTier);
  return (
    <div className="space-y-6">
      {plan.requirements.services.map((cat) => {
        const opts = plan.candidates[cat] ?? [];
        return (
          <div key={cat}>
            <h3 className="title-3 mb-3 text-plum-950">{CATEGORY_LABELS[cat]} <span className="caption-5 text-muted">· {opts.length} shortlisted</span></h3>
            {opts.length === 0 ? <p className="caption-2 text-bad">No available option on this date.</p> : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                {opts.map((o) => {
                  const chosen = rec?.items.some((i) => i.category === cat && i.vendorId === o.vendorId && i.cost === o.cost);
                  return (
                    <div key={`${o.vendorId}-${o.cost}`} className={cn("rounded-xl border bg-white p-4", chosen ? "border-plum-600 ring-2 ring-plum-200" : "border-line")}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <Link href={`/vendors/${o.vendorSlug}`} className="title-4 text-plum-950 hover:underline">{o.vendorName}</Link>
                          <p className="caption-5 text-muted">{o.title}</p>
                        </div>
                        {chosen && <Badge tone="plum">In recommended</Badge>}
                      </div>
                      <div className="mt-2 flex items-center gap-3"><span className="body-4 tabular">{formatINR(o.cost)}</span><Stars rating={o.vendorRating} size="xs" /><span className="caption-4 text-muted">Fit {Math.round(o.fit * 100)}%</span></div>
                      <ul className="mt-2 space-y-0.5">{o.facts.slice(0, 3).map((f) => <li key={f} className="caption-5 text-plum-800">• {f}</li>)}</ul>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function ScheduleView({ tasks, conflicts }: { tasks: ScheduleTask[]; conflicts: ScheduleConflict[] }) {
  const day = tasks.filter((t) => t.phase !== "preparation");
  const prep = tasks.filter((t) => t.phase === "preparation");
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
      <div className="lg:col-span-3">
        <ConflictList conflicts={conflicts} />
        <ol className="relative mt-4 space-y-0 border-l-2 border-ivory-300 pl-6">
          {day.map((t, i) => (
            <li key={i} className="relative pb-4">
              <span className={cn("absolute -left-[31px] top-1 size-3 rounded-full ring-4 ring-ivory-50", t.conflict ? "bg-bad" : t.phase === "program" ? "bg-marigold-500" : t.phase === "teardown" ? "bg-plum-300" : "bg-plum-600")} />
              <div className="flex flex-wrap items-baseline gap-x-3">
                <span className="caption-3 tabular text-plum-500">{formatTime(t.startsAt.slice(11))} to {formatTime(t.endsAt.slice(11))}{t.startsAt.slice(0, 10) !== tasks.find((x) => x.phase === "program")?.startsAt.slice(0, 10) ? ` · ${t.startsAt.slice(5, 10)}` : ""}</span>
                <span className="title-4 text-plum-950">{t.title}</span>
              </div>
              <p className="caption-5 text-muted">{t.owner}{t.conflict ? <span className="text-bad"> · {t.conflict}</span> : null}</p>
            </li>
          ))}
        </ol>
      </div>
      <div className="lg:col-span-2">
        <h4 className="title-4 mb-3 text-plum-950">Before the day</h4>
        <ul className="space-y-2">
          {prep.map((t, i) => (
            <li key={i} className="flex items-start gap-3 rounded-xl border border-line bg-white px-3 py-2">
              <span className="caption-3 w-14 shrink-0 tabular text-plum-500">{t.startsAt.slice(5, 10).split("-").reverse().join("/")}</span>
              <span className="body-6 text-plum-900">{t.title}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function ConflictList({ conflicts }: { conflicts: ScheduleConflict[] }) {
  if (conflicts.length === 0) return <p className="flex items-center gap-2 rounded-xl bg-good-bg px-4 py-3 body-5 text-good"><CheckCircle size={18} weight="fill" /> No scheduling conflicts detected.</p>;
  return (
    <ul className="space-y-2">
      {conflicts.map((c, i) => (
        <li key={i} className={cn("rounded-xl px-4 py-3", c.severity === "high" ? "bg-bad-bg" : c.severity === "medium" ? "bg-warn-bg" : "bg-ivory-200")}>
          <p className={cn("flex items-center gap-2 title-4", c.severity === "high" ? "text-bad" : c.severity === "medium" ? "text-warn" : "text-plum-900")}>
            {c.severity === "high" ? <WarningOctagon size={18} weight="fill" /> : <Warning size={18} weight="fill" />} {c.title}
          </p>
          <p className="caption-2 mt-1 text-plum-900">{c.detail}</p>
          <p className="caption-1 mt-1 text-plum-800">Suggested fix: {c.resolution}</p>
        </li>
      ))}
    </ul>
  );
}

export function NegotiationList({ items, eventId }: { items: NegotiationOpportunity[]; eventId: number }) {
  if (items.length === 0) return <p className="body-6 text-muted">Every recommended quote is at or below the market median. Nothing to negotiate.</p>;
  return (
    <ul className="space-y-3">
      {items.map((n) => (
        <li key={n.listingId} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white px-4 py-3">
          <div className="min-w-0">
            <p className="title-4 text-plum-950">{n.vendorName} <span className="caption-5 text-muted">· {CATEGORY_LABELS[n.category]}</span></p>
            <p className="caption-2 text-muted">{n.reason}. Market median {formatINR(n.marketMedian)}, low {formatINR(n.marketLow)}.</p>
          </div>
          <div className="text-right">
            <p className="body-4 tabular text-plum-950">{formatINR(n.currentPrice)} → {formatINR(n.targetPrice)}</p>
            <p className="caption-3 text-good">Save up to {formatINR(n.potentialSaving)}</p>
          </div>
        </li>
      ))}
      <li><Link href={`/events/${eventId}/quotations`} className="inline-flex items-center gap-1 button-sm text-plum-700 hover:underline">Open negotiation drafts <ArrowRight size={14} /></Link></li>
    </ul>
  );
}

export function MonitoringList({ checks, backups }: { checks: MonitoringCheck[]; backups?: Plan["contingencyPlans"] }) {
  return (
    <div className="space-y-4">
      <ul className="space-y-2">
        {checks.map((c, i) => (
          <li key={i} className="flex items-start gap-3">
            {c.status === "ok" ? <CheckCircle size={18} weight="fill" className="mt-0.5 shrink-0 text-good" /> : c.status === "warning" ? <Warning size={18} weight="fill" className="mt-0.5 shrink-0 text-marigold-600" /> : <XCircle size={18} weight="fill" className="mt-0.5 shrink-0 text-bad" />}
            <div><p className="title-4 text-plum-950">{c.check}</p><p className="caption-2 text-muted">{c.detail}</p></div>
          </li>
        ))}
      </ul>
      {backups && backups.length > 0 && (
        <div>
          <h4 className="title-4 mb-2 text-plum-950">Backup vendors on standby</h4>
          <ul className="space-y-1">
            {backups.map((b) => (
              <li key={b.category} className="flex flex-wrap justify-between gap-2 caption-2 text-plum-900">
                <span>{CATEGORY_LABELS[b.category]}: {b.primary} → <strong className="font-semibold">{b.backup}</strong></span>
                <span className={cn("tabular", b.costDelta > 0 ? "text-bad" : "text-good")}>{b.costDelta >= 0 ? "+" : "−"}{formatINR(Math.abs(b.costDelta))}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function ThemeCard({ theme }: { theme: ThemeRecommendation }) {
  return (
    <div>
      <div className="flex items-center gap-3">
        <div className="flex">{theme.palette.map((c) => <span key={c} className="-ml-1 size-7 rounded-full border-2 border-ivory-50 ring-1 ring-line first:ml-0" style={{ backgroundColor: c }} aria-hidden="true" />)}</div>
        <p className="title-3 text-plum-950">{theme.name}</p>
      </div>
      <ul className="mt-3 space-y-1">{theme.ideas.map((i) => <li key={i} className="caption-2 text-plum-900">• {i}</li>)}</ul>
    </div>
  );
}
