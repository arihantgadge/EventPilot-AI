"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowCounterClockwise, CheckCircle, Lightning, Binoculars, XCircle } from "@phosphor-icons/react/dist/ssr";
import { formatINR } from "@/lib/format";
import type { ActivityEvent, PlanOption } from "@/lib/types";
import { CATEGORY_LABELS } from "@/lib/types";
import { Button, cn } from "../ui";
import { api, streamNdjson } from "../ui/client";
import { useToast } from "../ui/Toast";
import { AgentActivityPanel } from "../plan/AgentActivityPanel";

export function EventSubnav({ eventId }: { eventId: number }) {
  const pathname = usePathname();
  const tabs = [
    ["", "Overview"], ["/packages", "Packages"], ["/budget", "Budget"], ["/quotations", "Quotations"],
    ["/guests", "Guests"], ["/invitation", "Invitation"], ["/attendance", "Attendance"], ["/expenses", "Expenses"],
  ];
  return (
    <nav aria-label="Event sections" className="scrollbar-thin -mx-4 overflow-x-auto px-4">
      <ul className="flex min-w-max gap-1 border-b border-line">
        {tabs.map(([path, label]) => {
          const href = `/events/${eventId}${path}`;
          const active = pathname === href;
          return (
            <li key={path}>
              <Link href={href} aria-current={active ? "page" : undefined} className={cn("block border-b-2 px-3 py-2 title-4 transition-colors duration-300 ease-expo", active ? "border-marigold-500 text-plum-950" : "border-transparent text-muted hover:text-plum-900")}>{label}</Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

interface Proposal {
  cancelledVendor: string; category: keyof typeof CATEGORY_LABELS; oldCost: number; newCost: number; delta: number; budget: number;
  otherCommitted: number; newTotal: number; contingencyLeft: number; withinBudget: boolean; explanation: string;
  replacement: PlanOption; alternatives: { vendorName: string; cost: number; quality: number }[];
}

export function ApprovalCard({ id, title, payload }: { id: number; title: string; payload: Proposal }) {
  const [busy, setBusy] = useState<"approve" | "reject" | null>(null);
  const { show } = useToast();
  const router = useRouter();
  const decide = async (decision: "approve" | "reject") => {
    setBusy(decision);
    try {
      await api(`/api/approvals/${id}`, { method: "POST", json: { decision } });
      show(decision === "approve" ? `${payload.replacement.vendorName} booked and the plan was updated` : "Replacement declined");
      router.refresh();
    } catch (err) {
      show(err instanceof Error ? err.message : "Could not record your decision", "error");
      setBusy(null);
    }
  };
  const r = payload.replacement;
  return (
    <div className="rounded-2xl border-2 border-marigold-500 bg-ivory-50 p-6 shadow-lg">
      <p className="caption-3 uppercase tracking-wide text-marigold-700">Monitoring Agent · approval required</p>
      <h3 className="heading-6 mt-1 text-plum-950">{title}</h3>
      <p className="body-6 mt-2 text-plum-900">{payload.explanation}</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-ivory-200 p-3"><p className="caption-4 text-muted">Cancelled</p><p className="title-4 text-plum-950 line-through decoration-bad">{payload.cancelledVendor}</p><p className="body-4 tabular">{formatINR(payload.oldCost)}</p></div>
        <div className="rounded-xl bg-plum-50 p-3 ring-1 ring-plum-200"><p className="caption-4 text-muted">Proposed</p><p className="title-4 text-plum-950">{r.vendorName}</p><p className="body-4 tabular">{formatINR(payload.newCost)} <span className={payload.delta > 0 ? "text-bad" : "text-good"}>({payload.delta >= 0 ? "+" : "−"}{formatINR(Math.abs(payload.delta))})</span></p></div>
        <div className="rounded-xl bg-ivory-200 p-3"><p className="caption-4 text-muted">Budget after change</p><p className="body-4 tabular text-plum-950">{formatINR(payload.newTotal)} of {formatINR(payload.budget)}</p><p className={cn("caption-2", payload.withinBudget ? "text-good" : "text-bad")}>{formatINR(payload.contingencyLeft)} {payload.withinBudget ? "left" : "over"}</p></div>
      </div>
      <ul className="mt-3 space-y-0.5">{r.components.map((c) => <li key={c.listingId} className="caption-2 text-plum-900">{c.quantity} × {c.title} at {formatINR(c.unitPrice)} = {formatINR(c.lineTotal)}</li>)}</ul>
      {payload.alternatives.length > 0 && <p className="caption-5 mt-2 text-muted">Other options considered: {payload.alternatives.map((a) => `${a.vendorName} (${formatINR(a.cost)})`).join(", ")}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button onClick={() => decide("approve")} loading={busy === "approve"} disabled={!!busy}><CheckCircle size={18} weight="fill" /> Approve and book {r.vendorName}</Button>
        <Button variant="secondary" onClick={() => decide("reject")} loading={busy === "reject"} disabled={!!busy}><XCircle size={18} /> Decline</Button>
      </div>
    </div>
  );
}

export function MonitorControls({ eventId, cancellable }: { eventId: number; cancellable: { category: string; vendor: string }[] }) {
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [category, setCategory] = useState(cancellable.find((c) => c.category === "catering")?.category ?? cancellable[0]?.category ?? "catering");
  const { show } = useToast();
  const router = useRouter();
  const go = async (url: string, body: unknown) => {
    setRunning(true); setEvents([]); setStatus(null);
    try {
      await streamNdjson(url, body, (line) => {
        if (line.type === "activity") setEvents((e) => [...e, line.event as ActivityEvent]);
        if (line.type === "status") setStatus(String(line.message));
        if (line.type === "error") show(String(line.message), "error");
        if (line.type === "complete") router.refresh();
      });
    } catch (err) {
      show(err instanceof Error ? err.message : "Monitoring failed", "error");
    } finally {
      setRunning(false);
    }
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2">
        <Button variant="plum" onClick={() => go(`/api/events/${eventId}/monitor`, {})} loading={running}><Binoculars size={18} /> Run monitoring scan</Button>
        {cancellable.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-marigold-500 bg-marigold-100 px-3 py-2">
            <span className="caption-3 uppercase tracking-wide text-marigold-700">Demo</span>
            <label htmlFor="cancel-cat" className="sr-only">Vendor to cancel</label>
            <select id="cancel-cat" value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-lg border border-line bg-white px-2 py-1 caption-2" disabled={running}>
              {cancellable.map((c) => <option key={c.category} value={c.category}>{CATEGORY_LABELS[c.category as keyof typeof CATEGORY_LABELS]}: {c.vendor}</option>)}
            </select>
            <Button size="sm" variant="danger" onClick={() => go(`/api/events/${eventId}/simulate-cancellation`, { category })} disabled={running}><Lightning size={16} weight="fill" /> Simulate vendor cancellation</Button>
          </div>
        )}
      </div>
      {status && <p className="caption-1 text-bad">{status}</p>}
      {(running || events.length > 0) && <AgentActivityPanel events={events} running={running} title="Monitoring Agent" />}
    </div>
  );
}

export function RestoreButton({ eventId, version }: { eventId: number; version: number }) {
  const [busy, setBusy] = useState(false);
  const { show } = useToast();
  const router = useRouter();
  return (
    <Button size="sm" variant="ghost" loading={busy} onClick={async () => {
      setBusy(true);
      try {
        const res = await api<{ version: number }>(`/api/events/${eventId}/restore`, { method: "POST", json: { version } });
        show(`Restored as version ${res.version}`);
        router.refresh();
      } catch (err) { show(err instanceof Error ? err.message : "Restore failed", "error"); }
      finally { setBusy(false); }
    }}><ArrowCounterClockwise size={14} /> Restore</Button>
  );
}
