import { all, get, json, run } from "../db";
import { ApiError } from "../errors";
import type { EventRequirements, Plan, Tier } from "../types";
import type { User } from "../auth-core";

export interface EventRow {
  id: number;
  organizer_id: number;
  title: string;
  event_type: string;
  city: string;
  date: string;
  start_time: string;
  duration_hours: number;
  guest_count: number;
  budget: number;
  status: "planning" | "planned" | "booked" | "completed" | "cancelled";
  current_version: number;
  selected_tier: Tier | null;
  requirements: string;
  prompt: string | null;
  created_at: string;
  updated_at: string;
}

export interface EventVersion {
  id: number;
  event_id: number;
  version: number;
  requirements: EventRequirements;
  plan: Plan;
  total_cost: number;
  change_summary: string;
  trigger: string;
  created_at: string;
}

type VersionRow = Omit<EventVersion, "requirements" | "plan"> & { requirements: string; plan: string };

export function getEvent(id: number): EventRow | null {
  return get<EventRow>("SELECT * FROM events WHERE id = ?", id) ?? null;
}

/** Loads an event and enforces that the user may access it (organizer owns it, admin sees all). */
export function getEventForUser(id: number, user: Pick<User, "id" | "role">): EventRow {
  const ev = getEvent(id);
  if (!ev) throw new ApiError(404, "Event not found.");
  if (ev.organizer_id !== user.id && user.role !== "admin") throw new ApiError(403, "You do not have access to this event.");
  return ev;
}

export function eventRequirements(ev: EventRow): EventRequirements {
  return json<EventRequirements>(ev.requirements, {} as EventRequirements);
}

export function listEventsForUser(userId: number): EventRow[] {
  return all<EventRow>("SELECT * FROM events WHERE organizer_id = ? ORDER BY date ASC", userId);
}

export function createEvent(organizerId: number, req: EventRequirements, prompt: string | null): number {
  return run(
    `INSERT INTO events (organizer_id, title, event_type, city, date, start_time, duration_hours, guest_count, budget, requirements, prompt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    organizerId, req.title, req.eventType, req.city, req.date, req.startTime, req.durationHours, req.guestCount, req.budget, JSON.stringify(req), prompt,
  ).lastId;
}

export function updateEventFromRequirements(eventId: number, req: EventRequirements) {
  run(
    `UPDATE events SET title = ?, event_type = ?, city = ?, date = ?, start_time = ?, duration_hours = ?, guest_count = ?, budget = ?,
       requirements = ?, updated_at = datetime('now') WHERE id = ?`,
    req.title, req.eventType, req.city, req.date, req.startTime, req.durationHours, req.guestCount, req.budget, JSON.stringify(req), eventId,
  );
}

export function toVersion(row: VersionRow): EventVersion {
  return { ...row, requirements: JSON.parse(row.requirements), plan: JSON.parse(row.plan) };
}

export function latestVersion(eventId: number): EventVersion | null {
  const row = get<VersionRow>("SELECT * FROM event_versions WHERE event_id = ? ORDER BY version DESC LIMIT 1", eventId);
  return row ? toVersion(row) : null;
}

export function getVersion(eventId: number, version: number): EventVersion | null {
  const row = get<VersionRow>("SELECT * FROM event_versions WHERE event_id = ? AND version = ?", eventId, version);
  return row ? toVersion(row) : null;
}

export function listVersions(eventId: number): Omit<EventVersion, "plan">[] {
  return all<Omit<VersionRow, "plan">>(
    "SELECT id, event_id, version, requirements, total_cost, change_summary, trigger, created_at FROM event_versions WHERE event_id = ? ORDER BY version DESC",
    eventId,
  ).map((r) => ({ ...r, requirements: JSON.parse(r.requirements) }));
}

export function saveVersion(eventId: number, plan: Plan, changeSummary: string, trigger: string): number {
  const current = get<{ v: number | null }>("SELECT MAX(version) AS v FROM event_versions WHERE event_id = ?", eventId)?.v ?? 0;
  const version = current + 1;
  const recommended = plan.packages.find((p) => p.tier === plan.recommendedTier);
  run(
    "INSERT INTO event_versions (event_id, version, requirements, plan, total_cost, change_summary, trigger) VALUES (?, ?, ?, ?, ?, ?, ?)",
    eventId, version, JSON.stringify(plan.requirements), JSON.stringify(plan), recommended?.total ?? 0, changeSummary, trigger,
  );
  run("UPDATE events SET current_version = ?, updated_at = datetime('now') WHERE id = ?", version, eventId);
  return version;
}

export function setEventStatus(eventId: number, status: EventRow["status"]) {
  run("UPDATE events SET status = ?, updated_at = datetime('now') WHERE id = ?", status, eventId);
}

// ───────────── Shared event memory ─────────────

export function remember(eventId: number, key: string, value: unknown, source: string) {
  run(
    `INSERT INTO event_memory (event_id, key, value, source) VALUES (?, ?, ?, ?)
     ON CONFLICT(event_id, key) DO UPDATE SET value = excluded.value, source = excluded.source, created_at = datetime('now')`,
    eventId, key, JSON.stringify(value), source,
  );
}

export function recall<T = unknown>(eventId: number, key: string): T | null {
  const row = get<{ value: string }>("SELECT value FROM event_memory WHERE event_id = ? AND key = ?", eventId, key);
  return row ? (JSON.parse(row.value) as T) : null;
}

export function memoryEntries(eventId: number) {
  return all<{ key: string; value: string; source: string; created_at: string }>(
    "SELECT key, value, source, created_at FROM event_memory WHERE event_id = ? ORDER BY key",
    eventId,
  ).map((r) => ({ ...r, value: JSON.parse(r.value) as unknown }));
}

// ───────────── Bookings ─────────────

export interface BookingRow {
  id: number;
  order_id: number;
  event_id: number | null;
  listing_id: number;
  vendor_id: number;
  category: string;
  title: string;
  quantity: number;
  days: number;
  unit_price: number;
  line_total: number;
  deposit: number;
  date: string;
  status: "confirmed" | "cancelled_by_vendor" | "replaced" | "cancelled" | "completed";
  replaced_by: number | null;
  cancel_reason: string | null;
  created_at: string;
  vendor_name: string;
  vendor_slug: string;
  vendor_user_id: number | null;
  unit: string;
}

export function eventBookings(eventId: number): BookingRow[] {
  return all<BookingRow>(
    `SELECT oi.*, v.name AS vendor_name, v.slug AS vendor_slug, v.user_id AS vendor_user_id, l.unit AS unit
     FROM order_items oi JOIN vendors v ON v.id = oi.vendor_id JOIN listings l ON l.id = oi.listing_id
     WHERE oi.event_id = ? ORDER BY oi.id`,
    eventId,
  );
}

export function committedSpend(eventId: number): number {
  return get<{ s: number | null }>(
    "SELECT SUM(line_total) AS s FROM order_items WHERE event_id = ? AND status = 'confirmed'",
    eventId,
  )?.s ?? 0;
}

export function pendingApprovals(eventId: number) {
  return all<{ id: number; type: string; title: string; payload: string; status: string; created_at: string }>(
    "SELECT * FROM approvals WHERE event_id = ? AND status = 'pending' ORDER BY id DESC",
    eventId,
  ).map((a) => ({ ...a, payload: JSON.parse(a.payload) as unknown }));
}
