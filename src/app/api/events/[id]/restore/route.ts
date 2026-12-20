import { z } from "zod";
import { intParam, ok, parseBody, withUser } from "@/lib/api";
import { restoreVersion } from "@/lib/agents/orchestrator";
import { getEventForUser } from "@/lib/repo/events";

const Body = z.object({ version: z.number().int().positive() });

export const POST = withUser<{ params: Promise<{ id: string }> }>(async (req, { params, user }) => {
  const id = intParam((await params).id);
  getEventForUser(id, user);
  const { version } = await parseBody(req, Body);
  return ok(await restoreVersion(id, version, user.id));
}, { role: "organizer" });
