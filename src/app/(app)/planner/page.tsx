import type { Metadata } from "next";
import { PlannerApp } from "@/components/plan/PlannerApp";
import { requireUser } from "@/lib/auth";
import { aiStatus } from "@/lib/ai/client";
import { all } from "@/lib/db";
import { getEvent, latestVersion } from "@/lib/repo/events";
import type { ActivityEvent } from "@/lib/types";

export const metadata: Metadata = { title: "AI planner" };

export default async function PlannerPage({ searchParams }: { searchParams: Promise<{ event?: string }> }) {
  const user = await requireUser("organizer");
  const { event } = await searchParams;
  let initial = null;
  const id = Number(event);
  if (id) {
    const ev = getEvent(id);
    const v = ev && ev.organizer_id === user.id ? latestVersion(id) : null;
    if (ev && v) {
      const lastRun = all<{ run_id: string }>("SELECT run_id FROM agent_runs WHERE event_id = ? ORDER BY id DESC LIMIT 1", id)[0]?.run_id;
      const activity = lastRun
        ? all<{ run_id: string; agent: string; kind: string; message: string; data: string | null; created_at: string }>("SELECT * FROM agent_runs WHERE event_id = ? AND run_id = ? ORDER BY id", id, lastRun)
            .map((r) => ({ runId: r.run_id, agent: r.agent, kind: r.kind, message: r.message, at: `${r.created_at.replace(" ", "T")}Z` }) as ActivityEvent)
        : [];
      initial = { eventId: id, plan: v.plan, activity, prompt: ev.prompt };
    }
  }
  return <PlannerApp key={initial?.eventId ?? "new"} initial={initial} aiMode={aiStatus().mode} />;
}
