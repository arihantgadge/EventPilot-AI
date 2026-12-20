import { z } from "zod";
import { parseBody, withUser } from "@/lib/api";
import { extractRequirements } from "@/lib/ai/extract";
import { planEvent } from "@/lib/agents/orchestrator";
import { newRunId } from "@/lib/agents/context";
import { AGENT_STEP_DELAY_MS, ndjsonStream } from "@/lib/stream";
import { RequirementsSchema, type EventRequirements } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const Body = z.object({
  prompt: z.string().trim().min(10, "Describe the event in a sentence or two.").max(2000),
  requirements: RequirementsSchema.optional(),
});

/** Natural language → structured requirements → multi-agent plan, streamed as NDJSON. */
export const POST = withUser(async (req, { user }) => {
  const body = await parseBody(req, Body);
  return ndjsonStream(async (send) => {
    const runId = newRunId();
    send({ type: "status", runId, message: "Understanding your request" });
    let requirements = body.requirements;
    if (!requirements) {
      const prefs = JSON.parse(user.preferences || "{}") as { defaultDiet?: EventRequirements["dietary"] };
      const extracted = await extractRequirements(body.prompt, { city: user.city ?? "Pune", diet: prefs.defaultDiet });
      requirements = extracted.requirements;
      send({ type: "requirements", requirements, assumptions: extracted.assumptions, source: extracted.source, note: extracted.note ?? null });
    } else {
      send({ type: "requirements", requirements, assumptions: [], source: "edited" });
    }
    const result = await planEvent({
      userId: user.id, requirements, prompt: body.prompt, runId, delayMs: AGENT_STEP_DELAY_MS,
      emit: (event) => send({ type: "activity", event }),
    });
    send({ type: "complete", eventId: result.eventId, version: result.version, plan: result.plan });
  });
}, { role: "organizer" });
