import { intParam, withUser } from "@/lib/api";
import { newContextFor } from "@/lib/agents/orchestrator";
import { runMonitoringScan } from "@/lib/agents/monitoring";
import { getEventForUser } from "@/lib/repo/events";
import { AGENT_STEP_DELAY_MS, ndjsonStream } from "@/lib/stream";

export const dynamic = "force-dynamic";

export const POST = withUser<{ params: Promise<{ id: string }> }>(async (_req, { params, user }) => {
  const id = intParam((await params).id);
  getEventForUser(id, user);
  return ndjsonStream(async (send) => {
    const ctx = newContextFor(user.id, id, (event) => send({ type: "activity", event }), AGENT_STEP_DELAY_MS);
    const result = await runMonitoringScan(id, ctx);
    send({ type: "complete", ...result });
  });
}, { role: "organizer" });
