import { all, get, run } from "../db";

export type NotificationType =
  | "plan_ready" | "booking_confirmed" | "vendor_cancelled" | "approval_required" | "replacement_confirmed"
  | "price_change" | "stock_alert" | "counteroffer" | "rsvp" | "payment" | "new_booking" | "schedule_conflict" | "system";

export function notify(input: { userId: number; eventId?: number | null; type: NotificationType; title: string; body: string; link?: string | null }) {
  return run(
    "INSERT INTO notifications (user_id, event_id, type, title, body, link) VALUES (?, ?, ?, ?, ?, ?)",
    input.userId, input.eventId ?? null, input.type, input.title, input.body, input.link ?? null,
  ).lastId;
}

export interface NotificationRow {
  id: number;
  user_id: number;
  event_id: number | null;
  type: NotificationType;
  title: string;
  body: string;
  link: string | null;
  read: number;
  created_at: string;
}

export function listNotifications(userId: number, opts: { unreadOnly?: boolean; limit?: number } = {}) {
  return all<NotificationRow>(
    `SELECT * FROM notifications WHERE user_id = ? ${opts.unreadOnly ? "AND read = 0" : ""} ORDER BY id DESC LIMIT ?`,
    userId, opts.limit ?? 100,
  );
}

export function unreadCount(userId: number): number {
  return get<{ c: number }>("SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND read = 0", userId)?.c ?? 0;
}

export function markRead(userId: number, ids: number[] | "all") {
  if (ids === "all") return run("UPDATE notifications SET read = 1 WHERE user_id = ?", userId).changes;
  let n = 0;
  for (const id of ids) n += run("UPDATE notifications SET read = 1 WHERE user_id = ? AND id = ?", userId, id).changes;
  return n;
}
