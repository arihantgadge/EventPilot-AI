import { z } from "zod";
import { intParam, ok, parseBody, withUser } from "@/lib/api";
import { run } from "@/lib/db";
import { generateInvitation } from "@/lib/ai/narrate";
import { eventRequirements, getEventForUser, latestVersion } from "@/lib/repo/events";

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("generate"), tone: z.enum(["warm", "formal", "playful", "nostalgic"]).default("warm"), host: z.string().trim().min(2).max(80) }),
  z.object({ action: z.literal("save"), template: z.enum(["marigold", "plum", "ivory"]), headline: z.string().trim().min(2).max(80), message: z.string().trim().min(5).max(400), hostLine: z.string().trim().min(2).max(100), dressCode: z.string().max(60).optional() }),
]);

export const POST = withUser<{ params: Promise<{ id: string }> }>(async (req, { params, user }) => {
  const id = intParam((await params).id);
  const ev = getEventForUser(id, user);
  const body = await parseBody(req, Body);
  if (body.action === "generate") {
    const theme = latestVersion(id)?.plan.theme?.name ?? null;
    return ok(await generateInvitation(eventRequirements(ev), body.host, theme, body.tone));
  }
  run(`INSERT INTO invitations (event_id, template, headline, message, host_line, dress_code) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(event_id) DO UPDATE SET template = excluded.template, headline = excluded.headline, message = excluded.message, host_line = excluded.host_line, dress_code = excluded.dress_code, updated_at = datetime('now')`,
    id, body.template, body.headline, body.message, body.hostLine, body.dressCode ?? null);
  return ok({ ok: true });
}, { role: "organizer" });
