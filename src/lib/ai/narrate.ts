import { formatDateLong, formatINR, formatTime } from "../format";
import type { EventRequirements, Language, Plan } from "../types";
import { CATEGORY_LABELS, EVENT_TYPE_LABELS } from "../types";
import { generateText, isAIEnabled } from "./client";
import { t } from "./i18n";

/** Deterministic summary built only from computed plan numbers. */
export function templateSummary(plan: Omit<Plan, "summary">): string {
  const req = plan.requirements;
  const rec = plan.packages.find((p) => p.tier === plan.recommendedTier);
  if (!rec) return `No complete package is possible for ${req.guestCount} guests in ${req.city} on ${req.date}. ${plan.feasibility.suggestions.join(" ")}`;
  const lang = req.language;
  const parts = [
    t(lang, "summary.intro", { type: EVENT_TYPE_LABELS[req.eventType].toLowerCase(), guests: req.guestCount, city: req.city, date: formatDateLong(req.date) }),
    t(lang, "summary.total", { total: formatINR(rec.total), budget: formatINR(req.budget), quality: rec.quality }),
    rec.items.map((i) => `${CATEGORY_LABELS[i.category]}: ${i.vendorName} (${formatINR(i.cost)})`).join("; ") + ".",
  ];
  if (rec.headroom > 0) parts.push(t(lang, "summary.headroom", { amount: formatINR(rec.headroom) }));
  const saving = plan.negotiation.reduce((s, n) => s + n.potentialSaving, 0);
  if (saving > 0) parts.push(t(lang, "summary.negotiation", { amount: formatINR(saving), count: plan.negotiation.length }));
  const high = plan.schedule.conflicts.filter((c) => c.severity === "high");
  if (high.length) parts.push(t(lang, "summary.conflicts", { count: high.length, first: high[0].title }));
  if (plan.theme) parts.push(t(lang, "summary.theme", { theme: plan.theme.name }));
  return parts.join(" ");
}

/** Claude rewrites the computed facts into a short narrative in the user's language; numbers come only from the plan. */
export async function narrateSummary(plan: Omit<Plan, "summary">): Promise<string> {
  const fallback = templateSummary(plan);
  if (!isAIEnabled()) return fallback;
  const rec = plan.packages.find((p) => p.tier === plan.recommendedTier);
  const facts = {
    requirements: plan.requirements,
    recommended: rec && { total: rec.total, quality: rec.quality, headroom: rec.headroom, items: rec.items.map((i) => ({ category: i.category, vendor: i.vendorName, cost: i.cost, why: i.rationale })) },
    alternatives: plan.packages.filter((p) => p !== rec).map((p) => ({ tier: p.tier, total: p.total, quality: p.quality })),
    negotiation: plan.negotiation.map((n) => ({ vendor: n.vendorName, saving: n.potentialSaving })),
    conflicts: plan.schedule.conflicts.map((c) => `${c.severity}: ${c.title}`),
    theme: plan.theme?.name,
    feasibility: plan.feasibility,
  };
  try {
    const text = await generateText({
      system: "You are the orchestrator of an event planning team. Summarise the plan for the organizer in 4 to 6 plain sentences. Use only numbers present in the facts; never invent prices or vendors. Mention the recommended total versus budget, the key vendors, the biggest saving opportunity and any high severity conflict. Indian rupee amounts use the ₹ symbol with Indian digit grouping.",
      user: `Write in ${languageName(plan.requirements.language)}.\n\nFacts:\n${JSON.stringify(facts, null, 2)}`,
      maxTokens: 1500,
    });
    return text || fallback;
  } catch {
    return fallback;
  }
}

export function languageName(l: Language) {
  return l === "hi" ? "Hindi" : l === "mr" ? "Marathi" : "English";
}

export async function polishCounteroffer(draft: string, context: { vendorName: string; language: Language }): Promise<{ text: string; source: "claude" | "template" }> {
  if (!isAIEnabled()) return { text: draft, source: "template" };
  try {
    const text = await generateText({
      system: "You polish negotiation emails for an Indian event organizer. Keep every number exactly as given. Be warm, specific and brief (under 140 words). Return only the email text.",
      user: `Language: ${languageName(context.language)}.\nVendor: ${context.vendorName}.\nDraft:\n${draft}`,
      maxTokens: 1200,
    });
    return { text: text || draft, source: "claude" };
  } catch {
    return { text: draft, source: "template" };
  }
}

export interface InvitationCopy { headline: string; message: string; hostLine: string; dressCode: string }

export function templateInvitation(req: EventRequirements, host: string, theme: string | null): InvitationCopy {
  const when = `${formatDateLong(req.date)} at ${formatTime(req.startTime)}`;
  const byType: Partial<Record<EventRequirements["eventType"], InvitationCopy>> = {
    farewell: { headline: "One last evening together", message: `Four years of classes, canteen chai and late night submissions. Join us to celebrate the batch on ${when} in ${req.city}.`, hostLine: `Hosted by ${host}`, dressCode: theme ? `${theme} inspired` : "Smart casual" },
    birthday: { headline: "Let's celebrate", message: `Cake, music and good company on ${when} in ${req.city}. Come hungry.`, hostLine: `With love, ${host}`, dressCode: "Colourful casual" },
    wedding: { headline: "Together with their families", message: `We request the pleasure of your company on ${when} in ${req.city}.`, hostLine: host, dressCode: "Traditional" },
    corporate: { headline: "You're invited", message: `Join the team on ${when} in ${req.city} for an evening of updates, recognition and dinner.`, hostLine: host, dressCode: "Business casual" },
  };
  return byType[req.eventType] ?? { headline: `${EVENT_TYPE_LABELS[req.eventType]}`, message: `Please join us on ${when} in ${req.city}.`, hostLine: `Hosted by ${host}`, dressCode: theme ?? "Smart casual" };
}

export async function generateInvitation(req: EventRequirements, host: string, theme: string | null, tone: string): Promise<InvitationCopy & { source: "claude" | "template" }> {
  const fallback = templateInvitation(req, host, theme);
  if (!isAIEnabled()) return { ...fallback, source: "template" };
  try {
    const text = await generateText({
      system: 'Write digital invitation copy. Respond with exactly four lines: HEADLINE: ..., MESSAGE: ..., HOST: ..., DRESS: ... The message must be under 45 words and include the date and city given. No hashtags.',
      user: `Language: ${languageName(req.language)}. Tone: ${tone}. Event: ${EVENT_TYPE_LABELS[req.eventType]} "${req.title}" on ${formatDateLong(req.date)} at ${formatTime(req.startTime)} in ${req.city}. Theme: ${theme ?? "none"}. Host: ${host}.`,
      maxTokens: 800,
    });
    const grab = (k: string) => text.match(new RegExp(`${k}:\\s*(.+)`))?.[1]?.trim();
    return { headline: grab("HEADLINE") ?? fallback.headline, message: grab("MESSAGE") ?? fallback.message, hostLine: grab("HOST") ?? fallback.hostLine, dressCode: grab("DRESS") ?? fallback.dressCode, source: "claude" };
  } catch {
    return { ...fallback, source: "template" };
  }
}
