import { z } from "zod";
import { ApiError, intParam, ok, parseBody, withUser } from "@/lib/api";
import { run } from "@/lib/db";
import { getEventForUser } from "@/lib/repo/events";
import { addGuests, guestStats, listGuests, parseGuestCsv } from "@/lib/repo/guests";

type Ctx = { params: Promise<{ id: string }> };

export const GET = withUser<Ctx>(async (_req, { params, user }) => {
  const id = intParam((await params).id);
  getEventForUser(id, user);
  const guests = listGuests(id);
  return ok({ guests, stats: guestStats(guests) });
});

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("add"), name: z.string().trim().min(2, "Enter the guest's name"), email: z.string().email().optional().or(z.literal("")), phone: z.string().optional(), group: z.string().optional(), dietary: z.string().optional(), plusOnes: z.number().int().min(0).max(5).optional() }),
  z.object({ action: z.literal("import"), csv: z.string().min(2) }),
  z.object({ action: z.literal("invite"), ids: z.union([z.array(z.number().int()), z.literal("pending")]) }),
]);

export const POST = withUser<Ctx>(async (req, { params, user }) => {
  const id = intParam((await params).id);
  getEventForUser(id, user);
  const body = await parseBody(req, Body);
  if (body.action === "add") {
    const [gid] = addGuests(id, [{ ...body, email: body.email || null }]);
    return ok({ id: gid }, { status: 201 });
  }
  if (body.action === "import") {
    const rows = parseGuestCsv(body.csv);
    if (rows.length === 0) throw new ApiError(400, "No guests found. Use one guest per line: name, email, phone, group.");
    return ok({ imported: addGuests(id, rows).length }, { status: 201 });
  }
  const res = body.ids === "pending"
    ? run("UPDATE guests SET invited_at = datetime('now') WHERE event_id = ? AND invited_at IS NULL", id)
    : body.ids.reduce((acc, gid) => ({ changes: acc.changes + run("UPDATE guests SET invited_at = datetime('now') WHERE event_id = ? AND id = ?", id, gid).changes }), { changes: 0 });
  return ok({ invited: res.changes });
}, { role: "organizer" });
