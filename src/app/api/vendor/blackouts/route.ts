import { z } from "zod";
import { ApiError, ok, parseBody, withUser } from "@/lib/api";
import { run } from "@/lib/db";
import { getVendorForUser } from "@/lib/repo/catalog";

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("add"), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date"), reason: z.string().trim().min(2).max(120).default("Unavailable") }),
  z.object({ action: z.literal("remove"), id: z.number().int() }),
]);

export const POST = withUser(async (req, { user }) => {
  const vendor = getVendorForUser(user.id);
  if (!vendor) throw new ApiError(404, "No vendor profile is linked to this account.");
  const b = await parseBody(req, Body);
  if (b.action === "add") return ok({ id: run("INSERT INTO blackout_dates (vendor_id, date, reason) VALUES (?, ?, ?)", vendor.id, b.date, b.reason).lastId }, { status: 201 });
  run("DELETE FROM blackout_dates WHERE id = ? AND vendor_id = ?", b.id, vendor.id);
  return ok({ ok: true });
}, { role: "vendor" });
