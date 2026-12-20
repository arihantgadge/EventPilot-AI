import { z, type ZodType } from "zod";
import { all, get } from "../db";
import { ApiError } from "../errors";
import { formatINR } from "../format";
import { checkAvailability, getListing, listListings, marketStats, type Listing } from "../repo/catalog";
import { committedSpend, eventRequirements, getEventForUser, latestVersion, listEventsForUser, pendingApprovals } from "../repo/events";
import { CATEGORIES, type AgentName } from "../types";
import type { AgentContext } from "./context";
import { buildBundles } from "./rental";

export interface ToolContext {
  userId: number;
  role: "organizer" | "vendor" | "admin";
  eventId?: number | null;
}

export interface ToolDef<I = unknown> {
  name: string;
  title: string;
  description: string;
  schema: ZodType<I>;
  readOnly: boolean;
  handler: (input: I, ctx: ToolContext) => Promise<unknown> | unknown;
}

const category = z.enum(CATEGORIES);
const eventIdField = z.number().int().positive().describe("Event id");

function def<I>(t: ToolDef<I>): ToolDef<unknown> {
  return t as unknown as ToolDef<unknown>;
}

function compactListing(l: Listing & { availability?: unknown }) {
  return {
    listingId: l.id, title: l.title, vendor: l.vendor_name, vendorSlug: l.vendor_slug, area: l.vendor_area, city: l.vendor_city,
    category: l.category, price: l.price, unit: l.unit, minQty: l.min_qty, rating: l.vendor_rating,
    capacity: l.capacity_max ? `${l.capacity_min}-${l.capacity_max}` : undefined, stock: l.stock ?? undefined,
    availability: l.availability,
  };
}

function planSummary(eventId: number, ctx: ToolContext) {
  const ev = getEventForUser(eventId, { id: ctx.userId, role: ctx.role });
  const v = latestVersion(eventId);
  if (!v) return { event: ev.title, status: ev.status, message: "No plan generated yet." };
  const tier = ev.selected_tier ?? v.plan.recommendedTier;
  const pkg = v.plan.packages.find((p) => p.tier === tier);
  return {
    eventId, title: ev.title, status: ev.status, version: v.version, requirements: v.requirements,
    selectedTier: tier,
    package: pkg && {
      total: pkg.total, quality: pkg.quality, withinBudget: pkg.withinBudget,
      items: pkg.items.map((i) => ({ category: i.category, vendor: i.vendorName, title: i.title, cost: i.cost, components: i.components.map((c) => `${c.quantity} × ${c.title} @ ${formatINR(c.unitPrice)}`) })),
    },
    otherTiers: v.plan.packages.map((p) => ({ tier: p.tier, total: p.total, quality: p.quality })),
    conflicts: v.plan.schedule.conflicts.map((c) => c.title),
    negotiation: v.plan.negotiation.map((n) => ({ vendor: n.vendorName, current: n.currentPrice, target: n.targetPrice, saving: n.potentialSaving })),
    pendingApprovals: pendingApprovals(eventId).map((a) => a.title),
  };
}

export const TOOLS: ToolDef<unknown>[] = [
  def({
    name: "search_vendors",
    title: "Search vendors",
    description: "Search marketplace listings by category, city and price, with live availability for a date.",
    readOnly: true,
    schema: z.object({
      category: category.optional(),
      city: z.string().optional(),
      query: z.string().optional().describe("Free text such as 'jain' or 'rooftop'"),
      maxPrice: z.number().optional().describe("Maximum unit price in INR"),
      minCapacity: z.number().int().optional(),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      limit: z.number().int().min(1).max(60).optional(),
    }),
    handler: (i: { category?: (typeof CATEGORIES)[number]; city?: string; query?: string; maxPrice?: number; minCapacity?: number; date?: string; limit?: number }, ctx) => {
      const results = listListings({ category: i.category, city: i.city, q: i.query, maxPrice: i.maxPrice, minCapacity: i.minCapacity, limit: i.limit ?? 10 })
        .map((l) => ({ ...l, availability: i.date ? checkAvailability(l, i.date, 1, ctx.eventId ?? undefined) : null }));
      return { count: results.length, results };
    },
  }),
  def({
    name: "check_availability",
    title: "Check availability",
    description: "Check whether a listing can be booked on a date for a quantity, considering bookings, stock and blackout dates.",
    readOnly: true,
    schema: z.object({ listingId: z.number().int(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), quantity: z.number().int().min(1).default(1) }),
    handler: (i: { listingId: number; date: string; quantity: number }, ctx) => {
      const l = getListing(i.listingId);
      if (!l) throw new ApiError(404, "Listing not found");
      return { listing: l.title, vendor: l.vendor_name, ...checkAvailability(l, i.date, i.quantity, ctx.eventId ?? undefined) };
    },
  }),
  def({
    name: "get_market_rates",
    title: "Market rates",
    description: "Median, low and high unit prices of comparable listings in a city.",
    readOnly: true,
    schema: z.object({ category, city: z.string(), unit: z.enum(["event", "plate", "day", "unit", "set", "pair"]) }),
    handler: (i: { category: (typeof CATEGORIES)[number]; city: string; unit: string }) => marketStats(i.category, i.city, i.unit),
  }),
  def({
    name: "build_equipment_bundle",
    title: "Build equipment bundle",
    description: "Size sound, lighting, AV, furniture or photography for a guest count and return one in stock bundle per vendor.",
    readOnly: true,
    schema: z.object({
      category: z.enum(["sound", "lighting", "av", "furniture", "photography"]),
      guestCount: z.number().int().min(1),
      city: z.string(),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      durationHours: z.number().default(5),
      excludeEventId: z.number().int().optional(),
    }),
    handler: (i: { category: "sound" | "lighting" | "av" | "furniture" | "photography"; guestCount: number; city: string; date: string; durationHours: number; excludeEventId?: number }) =>
      buildBundles(i.category, i, i.excludeEventId),
  }),
  def({
    name: "list_events",
    title: "List my events",
    description: "List the signed in organizer's events with status, date, guests and budget.",
    readOnly: true,
    schema: z.object({}),
    handler: (_i, ctx) => listEventsForUser(ctx.userId).map((e) => ({ eventId: e.id, title: e.title, date: e.date, city: e.city, guests: e.guest_count, budget: e.budget, status: e.status, version: e.current_version })),
  }),
  def({
    name: "get_event_plan",
    title: "Get event plan",
    description: "Current plan for an event: requirements, chosen package with vendor costs, conflicts, negotiation opportunities and pending approvals.",
    readOnly: true,
    schema: z.object({ eventId: eventIdField }),
    handler: (i: { eventId: number }, ctx) => planSummary(i.eventId, ctx),
  }),
  def({
    name: "get_budget_status",
    title: "Budget status",
    description: "Budget, planned spend per category versus allocation, committed bookings and remaining contingency.",
    readOnly: true,
    schema: z.object({ eventId: eventIdField }),
    handler: (i: { eventId: number }, ctx) => {
      const ev = getEventForUser(i.eventId, { id: ctx.userId, role: ctx.role });
      const v = latestVersion(i.eventId);
      const pkg = v?.plan.packages.find((p) => p.tier === (ev.selected_tier ?? v.plan.recommendedTier));
      const committed = committedSpend(i.eventId);
      return {
        budget: ev.budget, plannedTotal: pkg?.total ?? 0, committed, remainingAfterCommitted: ev.budget - committed,
        contingencyReserve: v?.plan.contingency ?? 0,
        categories: v?.plan.redistribution ?? [],
      };
    },
  }),
  def({
    name: "modify_event_requirements",
    title: "Modify event requirements",
    description: "Apply a natural language change (for example 'make it 250 guests and add a photographer'). Recalculates affected agents and saves a new plan version while keeping previous versions.",
    readOnly: false,
    schema: z.object({ eventId: eventIdField, instruction: z.string().min(3) }),
    handler: async (i: { eventId: number; instruction: string }, ctx) => {
      getEventForUser(i.eventId, { id: ctx.userId, role: ctx.role });
      const { modifyEvent } = await import("./orchestrator");
      const result = await modifyEvent({ eventId: i.eventId, userId: ctx.userId, instruction: i.instruction });
      return { version: result.version, changes: result.changes, diff: result.diff, summary: result.plan.summary };
    },
  }),
  def({
    name: "check_schedule",
    title: "Check schedule",
    description: "Timeline tasks and detected scheduling conflicts for an event.",
    readOnly: true,
    schema: z.object({ eventId: eventIdField }),
    handler: (i: { eventId: number }, ctx) => {
      getEventForUser(i.eventId, { id: ctx.userId, role: ctx.role });
      const v = latestVersion(i.eventId);
      return { conflicts: v?.plan.schedule.conflicts ?? [], tasks: (v?.plan.schedule.tasks ?? []).filter((t) => t.phase !== "preparation").map((t) => `${t.startsAt.slice(11)} ${t.title} (${t.owner})`) };
    },
  }),
  def({
    name: "run_monitoring_scan",
    title: "Run monitoring scan",
    description: "Check a booked event for vendor cancellations, stock problems and price changes. Cancellations produce a replacement proposal that the organizer must approve.",
    readOnly: false,
    schema: z.object({ eventId: eventIdField }),
    handler: async (i: { eventId: number }, ctx) => {
      getEventForUser(i.eventId, { id: ctx.userId, role: ctx.role });
      const { createContext } = await import("./context");
      const { runMonitoringScan } = await import("./monitoring");
      return runMonitoringScan(i.eventId, createContext({ userId: ctx.userId, eventId: i.eventId }));
    },
  }),
  def({
    name: "guest_summary",
    title: "Guest summary",
    description: "RSVP counts, dietary split and check ins for an event.",
    readOnly: true,
    schema: z.object({ eventId: eventIdField }),
    handler: (i: { eventId: number }, ctx) => {
      getEventForUser(i.eventId, { id: ctx.userId, role: ctx.role });
      const rows = all<{ rsvp: string; dietary: string; plus_ones: number; checked_in_at: string | null }>("SELECT rsvp, dietary, plus_ones, checked_in_at FROM guests WHERE event_id = ?", i.eventId);
      const count = (f: (r: (typeof rows)[number]) => boolean) => rows.filter(f).length;
      return {
        invited: rows.length, yes: count((r) => r.rsvp === "yes"), no: count((r) => r.rsvp === "no"), maybe: count((r) => r.rsvp === "maybe"), pending: count((r) => r.rsvp === "pending"),
        expectedHeadcount: rows.filter((r) => r.rsvp === "yes").reduce((s, r) => s + 1 + r.plus_ones, 0),
        checkedIn: count((r) => !!r.checked_in_at),
        dietary: Object.fromEntries([...new Set(rows.map((r) => r.dietary))].map((d) => [d, count((r) => r.dietary === d)])),
      };
    },
  }),
  def({
    name: "expense_balances",
    title: "Expense balances",
    description: "Who paid what for a group event, each person's balance and the minimum set of transfers to settle up.",
    readOnly: true,
    schema: z.object({ eventId: eventIdField }),
    handler: async (i: { eventId: number }, ctx) => {
      getEventForUser(i.eventId, { id: ctx.userId, role: ctx.role });
      const { loadExpenseState } = await import("../expenses");
      const s = loadExpenseState(i.eventId);
      return { total: s.total, balances: s.balances, settlements: s.suggested };
    },
  }),
  def({
    name: "add_to_cart",
    title: "Add to cart",
    description: "Add a listing to the organizer's cart for an event.",
    readOnly: false,
    schema: z.object({ listingId: z.number().int(), quantity: z.number().int().min(1), eventId: z.number().int().optional(), days: z.number().int().min(1).default(1) }),
    handler: async (i: { listingId: number; quantity: number; eventId?: number; days: number }, ctx) => {
      if (i.eventId) getEventForUser(i.eventId, { id: ctx.userId, role: ctx.role });
      const { addToCart } = await import("../repo/cart");
      return addToCart(ctx.userId, { listingId: i.listingId, quantity: i.quantity, eventId: i.eventId ?? null, days: i.days });
    },
  }),
];

export function getTool(name: string) {
  return TOOLS.find((t) => t.name === name);
}

/** JSON Schema for a tool's input, as MCP's tools/list and the Claude API both expect. */
export function toolInputSchema(t: ToolDef<unknown>): Record<string, unknown> {
  const schema = z.toJSONSchema(t.schema, { io: "input" }) as Record<string, unknown>;
  delete schema.$schema;
  return schema;
}

/** Validate and run a tool for an external caller (assistant or MCP client). */
export async function executeTool(name: string, rawInput: unknown, ctx: ToolContext): Promise<unknown> {
  const tool = getTool(name);
  if (!tool) throw new ApiError(404, `Unknown tool ${name}`);
  if (ctx.role === "vendor" && name !== "search_vendors" && name !== "get_market_rates" && name !== "check_availability") {
    throw new ApiError(403, "Vendor accounts can only use marketplace tools.");
  }
  const input = tool.schema.parse(rawInput ?? {});
  const result = await tool.handler(input, ctx);
  if (name === "search_vendors") {
    const r = result as { count: number; results: (Listing & { availability: unknown })[] };
    return { count: r.count, results: r.results.map(compactListing) };
  }
  return result;
}

/** Internal call made by an agent; logged to the live activity panel. */
export async function callTool(name: string, input: unknown, actx: AgentContext, agent: AgentName): Promise<unknown> {
  const tool = getTool(name);
  if (!tool) throw new Error(`Unknown tool ${name}`);
  const parsed = tool.schema.parse(input);
  const role = (get<{ role: ToolContext["role"] }>("SELECT role FROM users WHERE id = ?", actx.userId)?.role ?? "organizer");
  const result = await tool.handler(parsed, { userId: actx.userId, role, eventId: actx.eventId });
  const summary = result && typeof result === "object" && "count" in (result as object) ? `${(result as { count: number }).count} results`
    : result && typeof result === "object" && "options" in (result as object) ? `${(result as { options: unknown[] }).options.length} bundles`
    : "done";
  actx.log(agent, "tool", `${name}(${Object.entries(parsed as Record<string, unknown>).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}: ${typeof v === "string" ? v : JSON.stringify(v)}`).join(", ")}) → ${summary}`, { tool: name, input: parsed });
  return result;
}

export function requirementsOf(eventId: number, ctx: ToolContext) {
  return eventRequirements(getEventForUser(eventId, { id: ctx.userId, role: ctx.role }));
}
