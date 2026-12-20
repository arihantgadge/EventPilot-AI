import { z } from "zod";
import { intParam, ok, parseBody, withUser } from "@/lib/api";
import { getEventForUser } from "@/lib/repo/events";
import { checkIn, guestStats, listGuests } from "@/lib/repo/guests";

const Body = z.object({ token: z.string().trim().min(4, "Scan or type the code on the guest's pass") });

export const POST = withUser<{ params: Promise<{ id: string }> }>(async (req, { params, user }) => {
  const id = intParam((await params).id);
  getEventForUser(id, user);
  const { token } = await parseBody(req, Body);
  const raw = token.includes("/rsvp/") ? token.split("/rsvp/")[1].split(/[?#]/)[0] : token;
  const result = checkIn(id, raw);
  return ok({ ...result, stats: guestStats(listGuests(id)) });
}, { role: "organizer" });
