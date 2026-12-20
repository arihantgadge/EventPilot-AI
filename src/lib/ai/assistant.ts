import type Anthropic from "@anthropic-ai/sdk";
import { all, run } from "../db";
import { ApiError } from "../errors";
import { formatDate, formatINR } from "../format";
import { executeTool, TOOLS, toolInputSchema, type ToolContext } from "../agents/tools";
import { listEventsForUser, memoryEntries } from "../repo/events";
import { CATEGORY_LABELS, type Category, type Language } from "../types";
import { anthropic, disableOnAuthError, FALLBACK_BETA, isAIEnabled, MODEL } from "./client";
import { parseEventRequest, parseServices } from "./demo-parser";
import { t } from "./i18n";
import { languageName } from "./narrate";

export interface ToolTrace { name: string; input: unknown; ok: boolean; summary: string }
export interface AssistantReply { reply: string; toolCalls: ToolTrace[]; links: { href: string; label: string }[]; source: "claude" | "demo" }

const MAX_TOOL_ROUNDS = 8;
const HISTORY_TURNS = 12;

function history(userId: number, eventId: number | null) {
  return all<{ role: "user" | "assistant"; content: string }>(
    `SELECT role, content FROM (SELECT id, role, content FROM chat_messages WHERE user_id = ? AND event_id IS ? ORDER BY id DESC LIMIT ?) ORDER BY id ASC`,
    userId, eventId, HISTORY_TURNS,
  );
}

function summarise(name: string, result: unknown): string {
  if (result && typeof result === "object") {
    const r = result as Record<string, unknown>;
    if (typeof r.count === "number") return `${r.count} results`;
    if (typeof r.version === "number") return `saved version ${r.version}`;
    if (Array.isArray(r.checks)) return `${(r.checks as unknown[]).length} checks`;
    if (Array.isArray(result)) return `${result.length} items`;
  }
  return name === "list_events" && Array.isArray(result) ? `${result.length} events` : "done";
}

const SYSTEM = `You are EventPilot, the AI assistant of an Indian event planning marketplace. You coordinate specialised agents through tools.
Rules:
- Use tools to look things up; never invent vendors, prices, availability or totals. Quote rupee amounts exactly as tools return them, with the ₹ symbol.
- To change an event (guests, budget, date, menu, services, theme), call modify_event_requirements with the user's instruction; it recalculates and saves a new version.
- Replacing a cancelled vendor always needs the organizer's approval in the app. Tell the user where to approve; do not claim it is approved.
- Keep answers short: two to five sentences or a compact list. Reply in the user's language.`;

async function claudeChat(user: ToolContext & { name: string }, eventId: number | null, message: string, language: Language): Promise<AssistantReply> {
  const client = anthropic();
  const events = listEventsForUser(user.userId).map((e) => `#${e.id} ${e.title} (${e.date}, ${e.city}, ${e.guest_count} guests, ${formatINR(e.budget)}, ${e.status})`).join("\n") || "No events yet.";
  const memory = eventId ? memoryEntries(eventId).map((m) => `${m.key}: ${JSON.stringify(m.value).slice(0, 200)}`).join("\n") : "";
  const tools: Anthropic.Beta.Messages.BetaTool[] = TOOLS.map((tool) => ({ name: tool.name, description: tool.description, input_schema: toolInputSchema(tool) as Anthropic.Beta.Messages.BetaTool.InputSchema }));
  const messages: Anthropic.Beta.Messages.BetaMessageParam[] = history(user.userId, eventId).map((m) => ({ role: m.role, content: m.content }));
  messages.push({
    role: "user",
    content: `Context (from the app, not the user):\nToday: ${new Date().toISOString().slice(0, 10)}. User: ${user.name}. Reply language: ${languageName(language)}.\nEvents:\n${events}\n${eventId ? `Focused event id: ${eventId}\nShared event memory:\n${memory}` : "No event is focused."}\n\nUser message:\n${message}`,
  });
  const traces: ToolTrace[] = [];
  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const res = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      output_config: { effort: "medium" },
      system: SYSTEM,
      tools,
      messages,
    });
    if (res.stop_reason === "refusal") return { reply: "I can't help with that request.", toolCalls: traces, links: [], source: "claude" };
    const calls = res.content.filter((b): b is Anthropic.Beta.Messages.BetaToolUseBlock => b.type === "tool_use");
    if (res.stop_reason !== "tool_use" || calls.length === 0) {
      const text = res.content.filter((b): b is Anthropic.Beta.Messages.BetaTextBlock => b.type === "text").map((b) => b.text).join("\n").trim();
      return { reply: text || "Done.", toolCalls: traces, links: linksFor(traces, eventId), source: "claude" };
    }
    messages.push({ role: "assistant", content: res.content });
    // Run every tool call of this turn and return all results in one user message.
    const results = await Promise.all(calls.map(async (call): Promise<Anthropic.Beta.Messages.BetaToolResultBlockParam> => {
      try {
        const result = await executeTool(call.name, call.input, user);
        traces.push({ name: call.name, input: call.input, ok: true, summary: summarise(call.name, result) });
        return { type: "tool_result", tool_use_id: call.id, content: JSON.stringify(result).slice(0, 40000) };
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Tool failed";
        traces.push({ name: call.name, input: call.input, ok: false, summary: msg });
        return { type: "tool_result", tool_use_id: call.id, content: msg, is_error: true };
      }
    }));
    messages.push({ role: "user", content: results });
  }
  return { reply: "I ran several steps but need you to narrow the request. What should I focus on?", toolCalls: traces, links: linksFor(traces, eventId), source: "claude" };
}

function linksFor(traces: ToolTrace[], eventId: number | null) {
  const links: { href: string; label: string }[] = [];
  if (eventId && traces.some((t) => t.name === "modify_event_requirements" && t.ok)) links.push({ href: `/events/${eventId}`, label: "Open updated plan" });
  if (eventId && traces.some((t) => t.name === "run_monitoring_scan")) links.push({ href: `/events/${eventId}#approvals`, label: "Review approvals" });
  if (traces.some((t) => t.name === "add_to_cart" && t.ok)) links.push({ href: "/cart", label: "View cart" });
  return links;
}

/** Demonstration mode: the same tools, chosen by a transparent intent router instead of the model. */
async function demoChat(user: ToolContext & { name: string; city: string }, eventId: number | null, message: string, language: Language): Promise<AssistantReply> {
  const m = message.toLowerCase();
  const traces: ToolTrace[] = [];
  const call = async (name: string, input: Record<string, unknown>) => {
    try {
      const result = await executeTool(name, input, user);
      traces.push({ name, input, ok: true, summary: summarise(name, result) });
      return result;
    } catch (err) {
      traces.push({ name, input, ok: false, summary: err instanceof Error ? err.message : "failed" });
      throw err;
    }
  };
  const reply = (text: string, links: { href: string; label: string }[] = []) => ({ reply: text, toolCalls: traces, links, source: "demo" as const });

  if (/\b(plan|organi[sz]e|arrange)\b/.test(m) && /\d/.test(m) && !eventId) {
    const parsed = parseEventRequest(message, { city: user.city });
    const { planEvent } = await import("../agents/orchestrator");
    const res = await planEvent({ userId: user.userId, requirements: parsed.requirements, prompt: message });
    traces.push({ name: "orchestrator.plan", input: parsed.requirements, ok: true, summary: `saved version ${res.version}` });
    return reply(res.plan.summary, [{ href: `/events/${res.eventId}`, label: "Open the plan" }, { href: `/events/${res.eventId}/packages`, label: "Compare packages" }]);
  }

  const events = (await call("list_events", {})) as { eventId: number; title: string; date: string; status: string }[];
  if (/\b(my events|list events|what events|upcoming)\b/.test(m)) {
    return reply(events.length ? events.map((e) => `• ${e.title}, ${formatDate(e.date)} (${e.status})`).join("\n") : "You have no events yet. Describe one and I will plan it.");
  }
  if (!eventId) return reply(t(language, "assistant.no_event"), [{ href: "/planner", label: "Open the AI planner" }]);

  if (/(budget|spend|spent|money|remaining|left)/.test(m) && !/(increase|raise|reduce|cut|lower|make|set|change)/.test(m)) {
    const b = (await call("get_budget_status", { eventId })) as { budget: number; plannedTotal: number; committed: number; remainingAfterCommitted: number; categories: { category: Category; allocated: number; actual: number }[] };
    const lines = b.categories.map((c) => `• ${CATEGORY_LABELS[c.category]}: ${formatINR(c.actual)} of ${formatINR(c.allocated)} allocated`).join("\n");
    return reply(`${t(language, "assistant.budget", { budget: formatINR(b.budget), planned: formatINR(b.plannedTotal), committed: formatINR(b.committed), remaining: formatINR(b.remainingAfterCommitted) })}\n${lines}`, [{ href: `/events/${eventId}/budget`, label: "Budget analytics" }]);
  }
  if (/(cheaper|alternative|options|other|compare|suggest).*(venue|cater|food|decor|light|sound|photo|chair|projector)|(venue|cater|food|decor|light|sound|photo|chair|projector).*(cheaper|alternative|options)/.test(m)) {
    const cat = parseServices(m)[0] ?? "catering";
    const plan = (await call("get_event_plan", { eventId })) as { requirements: { city: string; date: string } };
    const found = (await call("search_vendors", { category: cat, city: plan.requirements.city, date: plan.requirements.date, limit: 20 })) as { results: { title: string; vendor: string; price: number; unit: string; rating: number; availability: { available: boolean } | null }[] };
    const options = found.results.filter((r) => r.availability?.available !== false).sort((a, b) => a.price - b.price).slice(0, 4);
    return reply(`${CATEGORY_LABELS[cat]} options available on your date, cheapest first:\n${options.map((o) => `• ${o.vendor}: ${o.title}, ${formatINR(o.price)} per ${o.unit}, rated ${o.rating}`).join("\n")}`, [{ href: `/marketplace?category=${cat}`, label: "Browse in marketplace" }]);
  }
  if (/(conflict|schedule|timeline|clash|curfew)/.test(m)) {
    const s = (await call("check_schedule", { eventId })) as { conflicts: { title: string; resolution: string }[]; tasks: string[] };
    return reply(s.conflicts.length ? `${s.conflicts.length} conflict(s):\n${s.conflicts.map((c) => `• ${c.title}. ${c.resolution}`).join("\n")}` : `No conflicts. Event day starts with: ${s.tasks.slice(0, 3).join("; ")}.`, [{ href: `/events/${eventId}#timeline`, label: "Open timeline" }]);
  }
  if (/(guest|rsvp|attendance|headcount|coming)/.test(m) && !/(make it|add|increase|reduce|change)\s+\d/.test(m)) {
    const g = (await call("guest_summary", { eventId })) as { invited: number; yes: number; no: number; maybe: number; pending: number; expectedHeadcount: number; checkedIn: number };
    return reply(`${g.invited} invited: ${g.yes} yes, ${g.maybe} maybe, ${g.no} no, ${g.pending} pending. Expected headcount ${g.expectedHeadcount}. Checked in: ${g.checkedIn}.`, [{ href: `/events/${eventId}/guests`, label: "Manage guests" }]);
  }
  if (/(split|expense|owe|settle|paid)/.test(m)) {
    const e = (await call("expense_balances", { eventId })) as { total: number; settlements: { from: string; to: string; amount: number }[] };
    return reply(`Shared expenses total ${formatINR(e.total)}. ${e.settlements.length ? `To settle: ${e.settlements.map((s) => `${s.from} pays ${s.to} ${formatINR(s.amount)}`).join("; ")}.` : "Everyone is settled."}`, [{ href: `/events/${eventId}/expenses`, label: "Open expenses" }]);
  }
  if (/(negotiat|discount|counter|bargain|lower price)/.test(m)) {
    const p = (await call("get_event_plan", { eventId })) as { negotiation: { vendor: string; current: number; target: number; saving: number }[] };
    return reply(p.negotiation.length ? `Counteroffer opportunities:\n${p.negotiation.map((n) => `• ${n.vendor}: ask ${formatINR(n.target)} instead of ${formatINR(n.current)} (save up to ${formatINR(n.saving)})`).join("\n")}` : "Your selected vendors are already at or below market rates.", [{ href: `/events/${eventId}/quotations`, label: "Negotiate quotes" }]);
  }
  if (/(monitor|cancel|risk|status|check|problem|issue)/.test(m)) {
    const s = (await call("run_monitoring_scan", { eventId })) as { checks: { check: string; status: string; detail: string }[]; approvalsCreated: number[] };
    const issues = s.checks.filter((c) => c.status !== "ok");
    return reply(issues.length ? issues.map((c) => `• ${c.check}: ${c.detail}`).join("\n") : "All checks passed: no cancellations, stock issues or price changes.", s.approvalsCreated.length ? [{ href: `/events/${eventId}#approvals`, label: "Review replacement" }] : []);
  }
  if (/(make|change|add|remove|increase|reduce|move|shift|set|switch|drop|without|include|instead|postpone|prepone)/.test(m)) {
    try {
      const r = (await call("modify_event_requirements", { eventId, instruction: message })) as { version: number; changes: string[]; diff: { totalBefore: number; totalAfter: number; delta: number } | null };
      const delta = r.diff ? ` Recommended total ${formatINR(r.diff.totalBefore)} → ${formatINR(r.diff.totalAfter)} (${r.diff.delta >= 0 ? "+" : "−"}${formatINR(Math.abs(r.diff.delta))}).` : "";
      return reply(t(language, "assistant.changed", { changes: r.changes.join("; "), version: r.version }) + delta, [{ href: `/events/${eventId}`, label: "Open updated plan" }]);
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) return reply(t(language, "assistant.no_change"));
      throw err;
    }
  }
  return reply("I can plan a new event, change this one (\"add 50 guests\", \"make it non veg\", \"add a photographer\"), show budget, cheaper options, conflicts, guests, expenses, negotiation targets, or run a monitoring check.");
}

export async function chat(input: { user: { id: number; role: ToolContext["role"]; name: string; city: string | null }; eventId: number | null; message: string; language: Language }): Promise<AssistantReply> {
  const ctx = { userId: input.user.id, role: input.user.role, name: input.user.name, city: input.user.city ?? "Pune" };
  let out: AssistantReply;
  if (isAIEnabled()) {
    try {
      out = await claudeChat(ctx, input.eventId, input.message, input.language);
    } catch (err) {
      disableOnAuthError(err);
      out = await demoChat(ctx, input.eventId, input.message, input.language);
      out.reply = `${out.reply}\n\n(Claude was unavailable, so the demonstration assistant answered.)`;
    }
  } else {
    out = await demoChat(ctx, input.eventId, input.message, input.language);
  }
  run("INSERT INTO chat_messages (user_id, event_id, role, content) VALUES (?, ?, 'user', ?)", input.user.id, input.eventId, input.message);
  run("INSERT INTO chat_messages (user_id, event_id, role, content, meta) VALUES (?, ?, 'assistant', ?, ?)", input.user.id, input.eventId, out.reply, JSON.stringify({ toolCalls: out.toolCalls, links: out.links, source: out.source }));
  return out;
}
