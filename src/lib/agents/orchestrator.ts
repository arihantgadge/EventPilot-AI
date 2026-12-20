import { get, json, run, tx } from "../db";
import { ApiError } from "../errors";
import { formatINR } from "../format";
import { extractChange } from "../ai/extract";
import { narrateSummary } from "../ai/narrate";
import { isAIEnabled } from "../ai/client";
import {
  createEvent, eventRequirements, getEvent, getVersion, latestVersion, saveVersion, setEventStatus, updateEventFromRequirements,
} from "../repo/events";
import { notify } from "../repo/notifications";
import { CATEGORY_LABELS, type Category, type EventRequirements, type Plan, type PlanOption, type RequirementChange } from "../types";
import { runBudgetAllocation, runBudgetOptimisation } from "./budget";
import { runCateringAgent } from "./catering";
import { createContext, type AgentContext, type Emit } from "./context";
import { runDecorationAgent } from "./decoration";
import { contingencyPlans, preflightChecks } from "./monitoring";
import { runNegotiationAgent } from "./negotiation";
import { RENTAL_CATEGORIES, runRentalAgent } from "./rental";
import { runSchedulingAgent } from "./scheduling";
import { runVenueAgent } from "./venue";

type Sourcing = "venue" | "catering" | "decoration" | "rental";

/** Which sourcing agents must recompute when a requirement field changes. Budget, negotiation, scheduling and monitoring always rerun. */
const AFFECTS: Record<string, Sourcing[]> = {
  guestCount: ["venue", "catering", "rental"],
  date: ["venue", "catering", "decoration", "rental"],
  city: ["venue", "catering", "decoration", "rental"],
  dietary: ["catering"],
  theme: ["decoration"],
  eventType: ["decoration"],
  startTime: ["venue", "catering"],
  durationHours: ["venue", "catering", "rental"],
  budget: [],
};

export function affectedAgents(change: RequirementChange | null): Set<Sourcing> | "all" {
  if (!change) return "all";
  const out = new Set<Sourcing>();
  for (const key of Object.keys(change)) for (const a of AFFECTS[key] ?? []) out.add(a);
  for (const c of [...(change.addServices ?? []), ...(change.services ?? [])]) {
    out.add(c === "venue" ? "venue" : c === "catering" ? "catering" : c === "decoration" ? "decoration" : "rental");
  }
  return out;
}

export interface PlanRunInput {
  userId: number;
  requirements: EventRequirements;
  prompt?: string | null;
  eventId?: number | null;
  emit?: Emit;
  delayMs?: number;
  trigger?: string;
  changeSummary?: string;
  change?: RequirementChange | null;
  runId?: string;
}

export interface PlanRunResult {
  eventId: number;
  version: number;
  plan: Plan;
  runId: string;
}

export async function planEvent(input: PlanRunInput): Promise<PlanRunResult> {
  const req = input.requirements;
  const eventId = input.eventId ?? createEvent(input.userId, req, input.prompt ?? null);
  const previous = input.eventId ? latestVersion(eventId) : null;
  const ctx = createContext({ userId: input.userId, eventId, emit: input.emit, useAI: isAIEnabled(), delayMs: input.delayMs ?? 0, runId: input.runId });

  ctx.log("orchestrator", "start", previous ? `Replanning ${req.title} (version ${previous.version} → ${previous.version + 1})` : `Planning ${req.title}`, { requirements: req });
  ctx.memory.set("event.requirements", req, "orchestrator");
  await ctx.pause();

  const prefs = json<{ contingencyPercent?: number }>(get<{ preferences: string }>("SELECT preferences FROM users WHERE id = ?", input.userId)?.preferences, {});
  const allocation = await runBudgetAllocation(req, ctx, (prefs.contingencyPercent ?? 5) / 100);

  // Sourcing agents run concurrently; unaffected ones reuse the previous version's shortlist.
  const affected = previous ? affectedAgents(input.change ?? null) : "all";
  const reuse = (agent: Sourcing) => previous && affected !== "all" && !affected.has(agent);
  const prevCands = previous?.plan.candidates ?? {};
  const reused: string[] = [];
  const wants = (c: Category) => req.services.includes(c);
  const rentalCats = RENTAL_CATEGORIES.filter(wants);

  const candidates: Partial<Record<Category, PlanOption[]>> = {};
  let theme: Plan["theme"] = previous?.plan.theme ?? null;
  const tasks: Promise<void>[] = [];

  const sourcing = async (agent: Sourcing, cats: Category[], work: () => Promise<void>) => {
    if (cats.length === 0) return;
    if (reuse(agent) && cats.every((c) => prevCands[c]?.length)) {
      for (const c of cats) candidates[c] = prevCands[c];
      reused.push(agent);
      ctx.log(agent, "result", `No relevant change, reusing ${cats.map((c) => CATEGORY_LABELS[c].toLowerCase()).join(", ")} shortlist from version ${previous!.version}`);
      return;
    }
    await work();
  };

  tasks.push(sourcing("venue", wants("venue") ? ["venue"] : [], async () => { candidates.venue = (await runVenueAgent(req, ctx)).options; }));
  tasks.push(sourcing("catering", wants("catering") ? ["catering"] : [], async () => { candidates.catering = (await runCateringAgent(req, ctx)).options; }));
  tasks.push(sourcing("decoration", wants("decoration") ? ["decoration"] : [], async () => {
    const r = await runDecorationAgent(req, ctx);
    candidates.decoration = r.options;
    theme = r.theme;
  }));
  tasks.push(sourcing("rental", rentalCats, async () => {
    const r = await runRentalAgent(req, ctx, rentalCats);
    Object.assign(candidates, r.byCategory);
  }));
  await Promise.all(tasks);

  const missing = req.services.filter((c) => !candidates[c]?.length);
  const warnings = missing.map((c) => `No available ${CATEGORY_LABELS[c].toLowerCase()} option in ${req.city} on ${req.date}.`);
  for (const w of warnings) ctx.log("orchestrator", "warning", w);

  const budget = await runBudgetOptimisation(req, ctx, candidates, allocation.lines, allocation.net);
  const recommended = budget.packages.find((p) => p.tier === budget.recommendedTier);
  const negotiation = await runNegotiationAgent(recommended, req, ctx);
  const schedule = await runSchedulingAgent(req, recommended, ctx);

  ctx.log("monitoring", "start", "Running preflight checks and preparing backups");
  await ctx.pause();
  const monitoring = preflightChecks(req, recommended, previous?.plan ?? null);
  const backups = contingencyPlans(recommended, candidates);
  ctx.log("monitoring", monitoring.some((m) => m.status !== "ok") ? "warning" : "result",
    `${monitoring.filter((m) => m.status === "ok").length}/${monitoring.length} checks passed, ${backups.length} backup vendors on standby`, { monitoring, backups });

  const partial: Omit<Plan, "summary"> = {
    requirements: req,
    allocation: allocation.lines,
    contingency: allocation.contingency,
    netBudget: allocation.net,
    candidates,
    packages: budget.packages,
    recommendedTier: budget.recommendedTier,
    redistribution: budget.redistribution,
    negotiation,
    schedule,
    monitoring,
    theme,
    contingencyPlans: backups,
    warnings,
    feasibility: budget.feasibility,
    reusedAgents: reused,
    generatedAt: new Date().toISOString(),
  };
  ctx.log("orchestrator", "tool", ctx.useAI ? "Asking Claude to summarise the computed plan" : "Composing summary from computed results (demonstration mode)");
  const summary = await narrateSummary(partial);
  const plan: Plan = { ...partial, summary };

  const version = tx(() => {
    if (input.eventId) updateEventFromRequirements(eventId, req);
    const v = saveVersion(eventId, plan, input.changeSummary ?? (previous ? "Plan updated" : "Initial plan"), input.trigger ?? (previous ? "modification" : "initial"));
    const ev = getEvent(eventId)!;
    if (ev.status === "planning") setEventStatus(eventId, "planned");
    persistSchedule(eventId, plan);
    return v;
  });

  notify({
    userId: input.userId, eventId, type: "plan_ready",
    title: previous ? `Version ${version} of ${req.title} is ready` : `Your plan for ${req.title} is ready`,
    body: recommended ? `Recommended package ${formatINR(recommended.total)} of ${formatINR(req.budget)} budget.` : "No package fits yet. Review the suggestions.",
    link: `/events/${eventId}`,
  });
  ctx.log("orchestrator", "done", `Saved version ${version}${reused.length ? `, reused ${reused.join(", ")} results` : ""}`, { eventId, version });
  return { eventId, version, plan, runId: ctx.runId };
}

export function persistSchedule(eventId: number, plan: Plan) {
  run("DELETE FROM schedule_tasks WHERE event_id = ?", eventId);
  for (const t of plan.schedule.tasks) {
    run("INSERT INTO schedule_tasks (event_id, title, phase, starts_at, ends_at, owner, vendor_id, conflict) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      eventId, t.title, t.phase, t.startsAt, t.endsAt, t.owner, t.vendorId, t.conflict);
  }
}

export interface PlanDiff {
  totalBefore: number;
  totalAfter: number;
  delta: number;
  items: { category: Category; before: string | null; after: string | null; costBefore: number; costAfter: number; delta: number }[];
  conflictsBefore: number;
  conflictsAfter: number;
}

export function diffPlans(before: Plan, after: Plan): PlanDiff {
  const pb = before.packages.find((p) => p.tier === before.recommendedTier);
  const pa = after.packages.find((p) => p.tier === after.recommendedTier);
  const cats = [...new Set([...(pb?.items ?? []), ...(pa?.items ?? [])].map((i) => i.category))];
  const items = cats.map((c) => {
    const b = pb?.items.find((i) => i.category === c);
    const a = pa?.items.find((i) => i.category === c);
    return { category: c, before: b ? `${b.vendorName}: ${b.title}` : null, after: a ? `${a.vendorName}: ${a.title}` : null, costBefore: b?.cost ?? 0, costAfter: a?.cost ?? 0, delta: (a?.cost ?? 0) - (b?.cost ?? 0) };
  }).filter((i) => i.delta !== 0 || i.before !== i.after);
  return {
    totalBefore: pb?.total ?? 0,
    totalAfter: pa?.total ?? 0,
    delta: (pa?.total ?? 0) - (pb?.total ?? 0),
    items,
    conflictsBefore: before.schedule.conflicts.length,
    conflictsAfter: after.schedule.conflicts.length,
  };
}

export async function modifyEvent(input: { eventId: number; userId: number; instruction: string; emit?: Emit; delayMs?: number; runId?: string }) {
  const ev = getEvent(input.eventId);
  if (!ev) throw new ApiError(404, "Event not found.");
  const current = eventRequirements(ev);
  const previous = latestVersion(input.eventId);
  const result = await extractChange(input.instruction, current);
  if (!result) throw new ApiError(422, "No requirement change found in that message. Try \"make it 250 guests\", \"add a photographer\" or \"move it to next Sunday\".");
  const out = await planEvent({
    userId: input.userId, eventId: input.eventId, requirements: result.next, emit: input.emit, delayMs: input.delayMs,
    trigger: "conversation", change: result.change, changeSummary: result.described.join("; "), runId: input.runId,
  });
  const diff = previous ? diffPlans(previous.plan, out.plan) : null;
  return { ...out, changes: result.described, diff, source: result.source };
}

export async function restoreVersion(eventId: number, version: number, userId: number) {
  const old = getVersion(eventId, version);
  if (!old) throw new ApiError(404, "Version not found.");
  const ev = getEvent(eventId)!;
  if (ev.organizer_id !== userId) throw new ApiError(403, "You do not have access to this event.");
  const newVersion = tx(() => {
    updateEventFromRequirements(eventId, old.requirements);
    const v = saveVersion(eventId, { ...old.plan, generatedAt: new Date().toISOString() }, `Restored version ${version}`, "restore");
    persistSchedule(eventId, old.plan);
    return v;
  });
  return { version: newVersion };
}

export function newContextFor(userId: number, eventId: number, emit?: Emit, delayMs = 0): AgentContext {
  return createContext({ userId, eventId, emit, delayMs, useAI: isAIEnabled() });
}
