import { all } from "../db";
import { daysBetween, today } from "../dates";
import type { Plan, PlanPackage } from "../types";
import { committedSpend, eventBookings, latestVersion, listEventsForUser, pendingApprovals, type EventRow } from "./events";
import { guestStats, listGuests } from "./guests";

export function selectedPackage(ev: EventRow, plan: Plan | undefined): PlanPackage | undefined {
  if (!plan) return undefined;
  return plan.packages.find((p) => p.tier === (ev.selected_tier ?? plan.recommendedTier)) ?? plan.packages[0];
}

/** Everything a dashboard card or the event workspace needs, computed from the database. */
export function eventOverview(ev: EventRow) {
  const version = latestVersion(ev.id);
  const plan = version?.plan;
  const pkg = selectedPackage(ev, plan);
  const committed = committedSpend(ev.id);
  const bookings = eventBookings(ev.id);
  const guests = guestStats(listGuests(ev.id));
  const approvals = pendingApprovals(ev.id);
  return {
    event: ev,
    version,
    plan,
    pkg,
    committed,
    planned: pkg?.total ?? 0,
    bookings,
    guests,
    approvals,
    daysLeft: daysBetween(today(), ev.date),
    conflicts: plan?.schedule.conflicts ?? [],
  };
}

export function organizerSummary(userId: number) {
  const events = listEventsForUser(userId);
  const upcoming = events.filter((e) => e.date >= today() && e.status !== "cancelled");
  const overviews = upcoming.map(eventOverview);
  const recentActivity = all<{ agent: string; kind: string; message: string; created_at: string; event_id: number; title: string }>(
    `SELECT a.agent, a.kind, a.message, a.created_at, a.event_id, e.title FROM agent_runs a JOIN events e ON e.id = a.event_id
     WHERE e.organizer_id = ? AND a.kind IN ('result','warning','done') ORDER BY a.id DESC LIMIT 8`,
    userId,
  );
  return {
    events,
    overviews,
    totals: {
      upcoming: upcoming.length,
      budget: upcoming.reduce((s, e) => s + e.budget, 0),
      committed: overviews.reduce((s, o) => s + o.committed, 0),
      planned: overviews.reduce((s, o) => s + o.planned, 0),
      approvals: overviews.reduce((s, o) => s + o.approvals.length, 0),
      guestsYes: overviews.reduce((s, o) => s + o.guests.headcount, 0),
    },
    recentActivity,
  };
}
