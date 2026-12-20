import { z } from "zod";
import { ApiError, intParam, ok, parseBody, withUser } from "@/lib/api";
import { get, run } from "@/lib/db";
import { getEventForUser } from "@/lib/repo/events";

type Ctx = { params: Promise<{ id: string; guestId: string }> };

const Patch = z.object({
  name: z.string().trim().min(2).optional(), email: z.string().email().nullable().optional(), phone: z.string().nullable().optional(),
  group: z.string().optional(), rsvp: z.enum(["pending", "yes", "no", "maybe"]).optional(), dietary: z.string().optional(),
  plusOnes: z.number().int().min(0).max(5).optional(), checkedIn: z.boolean().optional(),
});

function guestOf(eventId: number, guestId: number) {
  const g = get<{ id: number }>("SELECT id FROM guests WHERE id = ? AND event_id = ?", guestId, eventId);
  if (!g) throw new ApiError(404, "Guest not found.");
}

export const PATCH = withUser<Ctx>(async (req, { params, user }) => {
  const p = await params;
  const id = intParam(p.id); const gid = intParam(p.guestId, "guest");
  getEventForUser(id, user); guestOf(id, gid);
  const b = await parseBody(req, Patch);
  const map: [keyof typeof b, string][] = [["name", "name"], ["email", "email"], ["phone", "phone"], ["group", "group_name"], ["rsvp", "rsvp"], ["dietary", "dietary"], ["plusOnes", "plus_ones"]];
  for (const [k, col] of map) if (b[k] !== undefined) run(`UPDATE guests SET ${col} = ? WHERE id = ?`, b[k] as string | number | null, gid);
  if (b.checkedIn !== undefined) run(`UPDATE guests SET checked_in_at = ${b.checkedIn ? "datetime('now')" : "NULL"} WHERE id = ?`, gid);
  return ok({ ok: true });
}, { role: "organizer" });

export const DELETE = withUser<Ctx>(async (_req, { params, user }) => {
  const p = await params;
  const id = intParam(p.id); const gid = intParam(p.guestId, "guest");
  getEventForUser(id, user); guestOf(id, gid);
  run("DELETE FROM guests WHERE id = ?", gid);
  return ok({ ok: true });
}, { role: "organizer" });
