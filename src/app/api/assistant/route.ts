import { z } from "zod";
import { ok, parseBody, withUser } from "@/lib/api";
import { all, run } from "@/lib/db";
import { chat } from "@/lib/ai/assistant";
import { getEventForUser } from "@/lib/repo/events";
import { LANGUAGES } from "@/lib/types";

export const maxDuration = 300;

const Body = z.object({ message: z.string().trim().min(1).max(2000), eventId: z.number().int().positive().nullable().default(null), language: z.enum(LANGUAGES).default("en") });

export const POST = withUser(async (req, { user }) => {
  const b = await parseBody(req, Body);
  if (b.eventId) getEventForUser(b.eventId, user);
  return ok(await chat({ user, eventId: b.eventId, message: b.message, language: b.language }));
}, { role: "organizer" });

export const GET = withUser(async (req, { user }) => {
  const eventId = Number(new URL(req.url).searchParams.get("eventId")) || null;
  if (eventId) getEventForUser(eventId, user);
  const rows = all<{ id: number; role: string; content: string; meta: string | null; created_at: string }>(
    "SELECT id, role, content, meta, created_at FROM chat_messages WHERE user_id = ? AND event_id IS ? ORDER BY id DESC LIMIT 40", user.id, eventId);
  return ok({ messages: rows.reverse().map((r) => ({ ...r, meta: r.meta ? JSON.parse(r.meta) : null })) });
});

export const DELETE = withUser(async (req, { user }) => {
  const eventId = Number(new URL(req.url).searchParams.get("eventId")) || null;
  run("DELETE FROM chat_messages WHERE user_id = ? AND event_id IS ?", user.id, eventId);
  return ok({ ok: true });
});
