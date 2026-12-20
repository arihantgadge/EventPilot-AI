"use client";

import { useEffect, useMemo, useRef } from "react";
import {
  Brain, Buildings, CalendarCheck, CheckCircle, CookingPot, Database, Handshake, Palette, Binoculars, SpeakerHifi, Warning, Wallet, Wrench, XCircle, CircleNotch,
} from "@phosphor-icons/react/dist/ssr";
import { AGENTS, type ActivityEvent, type AgentName } from "@/lib/types";
import { cn } from "../ui";

const ICONS: Record<AgentName, typeof Brain> = {
  orchestrator: Brain, budget: Wallet, venue: Buildings, catering: CookingPot, decoration: Palette, rental: SpeakerHifi,
  negotiation: Handshake, scheduling: CalendarCheck, monitoring: Binoculars,
};

type Status = "idle" | "working" | "done" | "warning" | "reused";

function statusOf(agent: AgentName, events: ActivityEvent[], running: boolean): Status {
  const mine = events.filter((e) => e.agent === agent);
  if (mine.length === 0) return "idle";
  const last = mine[mine.length - 1];
  if (mine.some((e) => e.kind === "result" && /reusing/i.test(e.message)) && mine.length === 1) return "reused";
  if (last.kind === "start" || last.kind === "tool" || last.kind === "memory") return running ? "working" : "done";
  if (mine.some((e) => e.kind === "warning" || e.kind === "error")) return "warning";
  return "done";
}

export function AgentActivityPanel({ events, running, title = "Agent activity" }: { events: ActivityEvent[]; running: boolean; title?: string }) {
  const logRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [events.length]);

  const statuses = useMemo(() => Object.fromEntries(AGENTS.map((a) => [a.id, statusOf(a.id, events, running)])) as Record<string, Status>, [events, running]);
  const done = Object.values(statuses).filter((s) => s === "done" || s === "warning" || s === "reused").length;
  const toolCalls = events.filter((e) => e.kind === "tool").length;
  const memoryWrites = events.filter((e) => e.kind === "memory").length;

  return (
    <section className="overflow-hidden rounded-2xl bg-plum-950 text-ivory-50" aria-label={title} aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-plum-800 px-6 py-4">
        <div className="flex items-center gap-3">
          <span className={cn("flex size-9 items-center justify-center rounded-xl", running ? "bg-marigold-500 text-plum-950" : "bg-plum-800 text-marigold-400")}>
            <Brain size={20} weight="fill" className={running ? "animate-pulse" : ""} />
          </span>
          <div>
            <h2 className="title-3">{title}</h2>
            <p className="caption-5 text-plum-300">{running ? "Orchestrator is coordinating agents" : events.length ? `Completed: ${done} of 8 agents reported` : "Waiting for your request"}</p>
          </div>
        </div>
        <div className="flex gap-4 caption-4 text-plum-200 tabular">
          <span className="flex items-center gap-1"><Wrench size={14} /> {toolCalls} tool calls</span>
          <span className="flex items-center gap-1"><Database size={14} /> {memoryWrites} memory writes</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 p-4 sm:grid-cols-4">
        {AGENTS.map((a) => {
          const Icon = ICONS[a.id];
          const s = statuses[a.id];
          return (
            <div key={a.id} className={cn("rounded-xl border px-3 py-3 transition-colors duration-500 ease-expo", s === "working" ? "border-marigold-500 bg-plum-800" : s === "idle" ? "border-plum-800 bg-plum-900/40" : "border-plum-700 bg-plum-900")} title={a.role}>
              <div className="flex items-center justify-between">
                <Icon size={18} weight={s === "idle" ? "regular" : "fill"} className={s === "idle" ? "text-plum-400" : "text-marigold-400"} />
                {s === "working" && <CircleNotch size={14} className="animate-spin text-marigold-400" aria-label="Working" />}
                {s === "done" && <CheckCircle size={14} weight="fill" className="text-green-400" aria-label="Done" />}
                {s === "reused" && <CheckCircle size={14} className="text-plum-300" aria-label="Reused" />}
                {s === "warning" && <Warning size={14} weight="fill" className="text-marigold-400" aria-label="Needs attention" />}
              </div>
              <p className="title-5 mt-2 text-ivory-50">{a.name}</p>
              <p className="caption-5 mt-0.5 text-plum-300">{s === "idle" ? "Idle" : s === "working" ? "Working" : s === "reused" ? "Reused previous result" : s === "warning" ? "Finished with notes" : "Finished"}</p>
            </div>
          );
        })}
      </div>

      <ol ref={logRef} className="scrollbar-thin max-h-80 space-y-1 overflow-y-auto border-t border-plum-800 px-4 py-3 font-mono text-xs">
        {events.length === 0 && <li className="caption-5 py-6 text-center font-sans text-plum-400">Agent steps, tool calls and memory writes will stream here.</li>}
        {events.map((e, i) => {
          const Icon = ICONS[e.agent] ?? Brain;
          return (
            <li key={i} className="flex animate-[fade_300ms_var(--ease-out-expo)_both] items-start gap-2 rounded-lg px-2 py-1 hover:bg-plum-900">
              <span className="mt-0.5 shrink-0">
                {e.kind === "warning" ? <Warning size={14} className="text-marigold-400" /> : e.kind === "error" ? <XCircle size={14} className="text-red-400" /> : e.kind === "tool" ? <Wrench size={14} className="text-plum-300" /> : e.kind === "memory" ? <Database size={14} className="text-plum-300" /> : <Icon size={14} className={e.kind === "result" || e.kind === "done" ? "text-green-400" : "text-marigold-400"} />}
              </span>
              <span className="shrink-0 text-plum-400">{new Date(e.at).toLocaleTimeString("en-IN", { hour12: false })}</span>
              <span className="shrink-0 font-semibold text-plum-200">{e.agent}</span>
              <span className={cn("min-w-0 break-words", e.kind === "tool" || e.kind === "memory" ? "text-plum-300" : "text-ivory-100")}>{e.message}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
