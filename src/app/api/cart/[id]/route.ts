import { z } from "zod";
import { intParam, ok, parseBody, withUser } from "@/lib/api";
import { cartLines, cartTotals, removeCartLine, updateCartLine } from "@/lib/repo/cart";

const Patch = z.object({ quantity: z.number().int().min(0).max(5000).optional(), days: z.number().int().min(1).max(14).optional(), eventId: z.number().int().positive().nullable().optional() });

export const PATCH = withUser<{ params: Promise<{ id: string }> }>(async (req, { params, user }) => {
  const id = intParam((await params).id);
  updateCartLine(user.id, id, await parseBody(req, Patch));
  const lines = cartLines(user.id);
  return ok({ lines, totals: cartTotals(lines) });
});

export const DELETE = withUser<{ params: Promise<{ id: string }> }>(async (_req, { params, user }) => {
  removeCartLine(user.id, intParam((await params).id));
  const lines = cartLines(user.id);
  return ok({ lines, totals: cartTotals(lines) });
});
