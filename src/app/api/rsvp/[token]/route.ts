import { z } from "zod";
import { ApiError, ok, parseBody, withErrors } from "@/lib/api";
import { run } from "@/lib/db";
import { getEvent } from "@/lib/repo/events";
import { getGuestByToken } from "@/lib/repo/guests";
import { notify } from "@/lib/repo/notifications";

const Body = z.object({ rsvp: z.enum(["yes", "no", "maybe"]), plusOnes: z.number().int().min(0).max(5).default(0), dietary: z.enum(["veg", "jain", "vegan", "non_veg"]).default("veg") });

/** Public endpoint used by the invitation link. The QR token is the guest's credential. */
export const POST = withErrors<{ params: Promise<{ token: string }> }>(async (req, { params }) => {
  const token = (await params).token;
  const guest = getGuestByToken(token);
  if (!guest) throw new ApiError(404, "This invitation link is not valid.");
  const b = await parseBody(req, Body);
  run("UPDATE guests SET rsvp = ?, plus_ones = ?, dietary = ? WHERE id = ?", b.rsvp, b.rsvp === "yes" ? b.plusOnes : 0, b.dietary, guest.id);
  const ev = getEvent(guest.event_id)!;
  notify({ userId: ev.organizer_id, eventId: ev.id, type: "rsvp", title: `${guest.name} replied ${b.rsvp === "yes" ? "Yes" : b.rsvp === "no" ? "No" : "Maybe"}`, body: `${ev.title}${b.rsvp === "yes" && b.plusOnes ? `, bringing ${b.plusOnes} guest(s)` : ""}.`, link: `/events/${ev.id}/guests` });
  return ok({ ok: true });
});
