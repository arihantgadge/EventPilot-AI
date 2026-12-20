import { z } from "zod";
import { ok, parseBody, withUser } from "@/lib/api";
import { listNotifications, markRead, unreadCount } from "@/lib/repo/notifications";
import { cartCount } from "@/lib/repo/cart";

export const GET = withUser(async (req, { user }) => {
  const url = new URL(req.url);
  const limit = Math.min(100, Number(url.searchParams.get("limit") ?? 20));
  return ok({ unread: unreadCount(user.id), cart: cartCount(user.id), items: listNotifications(user.id, { limit }) });
});

const Body = z.object({ ids: z.union([z.array(z.number().int()), z.literal("all")]) });

export const POST = withUser(async (req, { user }) => {
  const { ids } = await parseBody(req, Body);
  return ok({ updated: markRead(user.id, ids), unread: unreadCount(user.id) });
});
