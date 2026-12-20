import { z } from "zod";
import { ok, parseBody, withUser } from "@/lib/api";
import { addToCart, cartLines, cartTotals, clearCart, validateCart } from "@/lib/repo/cart";

export const GET = withUser(async (_req, { user }) => {
  const lines = cartLines(user.id);
  return ok({ lines, totals: cartTotals(lines), issues: validateCart(user.id) });
});

const Body = z.object({ listingId: z.number().int().positive(), quantity: z.number().int().min(1).max(5000), eventId: z.number().int().positive().nullable().default(null), days: z.number().int().min(1).max(14).default(1), mode: z.enum(["add", "set"]).default("add") });

export const POST = withUser(async (req, { user }) => {
  const body = await parseBody(req, Body);
  const line = addToCart(user.id, body);
  const lines = cartLines(user.id);
  return ok({ line, totals: cartTotals(lines), count: lines.length }, { status: 201 });
});

export const DELETE = withUser(async (_req, { user }) => {
  clearCart(user.id);
  return ok({ ok: true });
});
