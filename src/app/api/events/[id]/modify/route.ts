import { z } from "zod";
import { intParam, parseBody, withUser } from "@/lib/api";
import { modifyEvent, planEvent, diffPlans } from "@/lib/agents/orchestrator";
import { newRunId } from "@/lib/agents/context";
import { eventRequirements, getEventForUser, latestVersion } from "@/lib/repo/events";
import { AGENT_STEP_DELAY_MS, ndjsonStream } from "@/lib/stream";
import { RequirementChangeSchema, RequirementsSchema } from "@/lib/types";
import { applyChange } from "@/lib/ai/demo-parser";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const Body = z.object({
  instruction: z.string().trim().min(3).max(1000).optional(),
  changes: RequirementChangeSchema.optional(),
}).refine((b) => b.instruction || b.changes, "Send an instruction or a set of changes.");

/** Conversational or form based modification: recalculates affected agents and saves a new version. */
export const POST = withUser<{ params: Promise<{ id: string }> }>(async (req, { params, user }) => {
  const id = intParam((await params).id);
  const ev = getEventForUser(id, user);
  const body = await parseBody(req, Body);
  return ndjsonStream(async (send) => {
    const runId = newRunId();
    const emit = (event: unknown) => send({ type: "activity", event });
    if (body.instruction) {
      send({ type: "status", runId, message: "Reading your change" });
      const result = await modifyEvent({ eventId: id, userId: user.id, instruction: body.instruction, emit, delayMs: AGENT_STEP_DELAY_MS, runId });
      send({ type: "complete", eventId: id, version: result.version, changes: result.changes, diff: result.diff, plan: result.plan, source: result.source });
    } else {
      const current = eventRequirements(ev);
      const previous = latestVersion(id);
      const next = RequirementsSchema.parse(applyChange(current, body.changes!));
      const described = Object.keys(body.changes!).map((k) => `${k} updated`);
      const result = await planEvent({ userId: user.id, eventId: id, requirements: next, emit, delayMs: AGENT_STEP_DELAY_MS, trigger: "edit", change: body.changes!, changeSummary: `Edited ${described.join(", ")}`, runId });
      send({ type: "complete", eventId: id, version: result.version, changes: described, diff: previous ? diffPlans(previous.plan, result.plan) : null, plan: result.plan, source: "form" });
    }
  });
}, { role: "organizer" });
