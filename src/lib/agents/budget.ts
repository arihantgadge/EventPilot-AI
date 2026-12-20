import { formatINR } from "../format";
import type { BudgetAllocationLine, Category, EventRequirements, EventType, PlanOption, PlanPackage, Tier } from "../types";
import { CATEGORY_LABELS } from "../types";
import type { AgentContext } from "./context";
import { BASE_WEIGHTS, CATEGORY_IMPORTANCE, round } from "./scoring";

const TYPE_ADJUST: Partial<Record<EventType, Partial<Record<Category, number>>>> = {
  wedding: { decoration: 16, photography: 12, venue: 28 },
  reception: { decoration: 14, photography: 10 },
  engagement: { decoration: 14, photography: 10 },
  birthday: { decoration: 14 },
  corporate: { av: 10, sound: 9, decoration: 6 },
  conference: { av: 12, sound: 9, decoration: 5, venue: 30 },
  college_fest: { sound: 12, lighting: 10 },
};

export const CONTINGENCY_RATE = 0.05;

export function contingencyFor(budget: number, rate = CONTINGENCY_RATE): number {
  if (rate <= 0) return 0;
  return Math.max(1000, Math.round(budget * rate));
}

/** Splits the budget across requested services using event type weights, after holding back a contingency reserve. */
export function allocateBudget(req: Pick<EventRequirements, "budget" | "services" | "eventType">, rate = CONTINGENCY_RATE): { lines: BudgetAllocationLine[]; contingency: number; net: number } {
  const contingency = contingencyFor(req.budget, rate);
  const net = req.budget - contingency;
  const weights = req.services.map((c) => ({ c, w: TYPE_ADJUST[req.eventType]?.[c] ?? BASE_WEIGHTS[c] }));
  const total = weights.reduce((s, x) => s + x.w, 0);
  let assigned = 0;
  const lines = weights.map(({ c, w }, i) => {
    const allocated = i === weights.length - 1 ? net - assigned : Math.round((net * w) / total);
    assigned += allocated;
    return { category: c, allocated, share: round(w / total, 4) };
  });
  return { lines, contingency, net };
}

interface Choice {
  items: PlanOption[];
  total: number;
  score: number;
}

/**
 * Exhaustive multiple choice knapsack: pick exactly one option per category.
 * objective "min_cost" finds the cheapest package; "max_quality" maximises importance weighted quality under the cap.
 * Shortlists keep each category to six options or fewer, so the search space stays small.
 */
export function optimise(groups: PlanOption[][], cap: number, objective: "min_cost" | "max_quality"): Choice | null {
  let best: Choice | null = null;
  const n = groups.length;
  const minRemaining = new Array(n + 1).fill(0);
  for (let i = n - 1; i >= 0; i--) minRemaining[i] = minRemaining[i + 1] + Math.min(...groups[i].map((o) => o.cost));

  const pick: PlanOption[] = [];
  const walk = (i: number, total: number, score: number) => {
    if (total + minRemaining[i] > cap) return; // prune: cannot fit even with the cheapest remaining options
    if (i === n) {
      const better = !best
        || (objective === "min_cost" ? total < best.total || (total === best.total && score > best.score)
          : score > best.score + 1e-9 || (Math.abs(score - best.score) < 1e-9 && total < best.total));
      if (better) best = { items: [...pick], total, score };
      return;
    }
    for (const o of groups[i]) {
      pick.push(o);
      walk(i + 1, total + o.cost, score + o.quality * CATEGORY_IMPORTANCE[o.category]);
      pick.pop();
    }
  };
  walk(0, 0, 0);
  return best;
}

function toPackage(tier: Tier, label: string, choice: Choice, budget: number, netBudget: number): PlanPackage {
  const maxScore = choice.items.reduce((s, o) => s + CATEGORY_IMPORTANCE[o.category], 0);
  return {
    tier,
    label,
    items: choice.items,
    total: choice.total,
    deposit: choice.items.reduce((s, o) => s + o.deposit, 0),
    quality: Math.round((choice.score / Math.max(maxScore, 1e-9)) * 100),
    withinBudget: choice.total <= netBudget,
    overBy: Math.max(0, choice.total - budget),
    headroom: budget - choice.total,
  };
}

export interface BudgetOutcome {
  packages: PlanPackage[];
  recommendedTier: Tier;
  feasibility: { feasible: boolean; minimumCost: number; suggestions: string[] };
  redistribution: { category: Category; allocated: number; actual: number; delta: number }[];
}

export function buildPackages(req: EventRequirements, candidates: Partial<Record<Category, PlanOption[]>>, allocation: BudgetAllocationLine[], netBudget: number): BudgetOutcome {
  const cats = req.services.filter((c) => (candidates[c]?.length ?? 0) > 0);
  const groups = cats.map((c) => candidates[c]!);
  const packages: PlanPackage[] = [];
  const suggestions: string[] = [];

  if (groups.length === 0) {
    return { packages, recommendedTier: "balanced", feasibility: { feasible: false, minimumCost: 0, suggestions: ["No vendors matched. Try another city or date."] }, redistribution: [] };
  }

  const essential = optimise(groups, Number.POSITIVE_INFINITY, "min_cost")!;
  const minimumCost = essential.total;
  packages.push(toPackage("essential", "Essential", essential, req.budget, netBudget));

  const balanced = optimise(groups, netBudget, "max_quality");
  if (balanced) packages.push(toPackage("balanced", "Balanced (recommended)", balanced, req.budget, netBudget));

  const premium = optimise(groups, Math.max(req.budget * 1.3, netBudget), "max_quality");
  if (premium && (!balanced || premium.total !== balanced.total || premium.items.some((o, i) => o !== balanced.items[i]))) {
    packages.push(toPackage("premium", "Premium", premium, req.budget, netBudget));
  }

  const feasible = minimumCost <= netBudget;
  if (!feasible) {
    const gap = minimumCost - netBudget;
    suggestions.push(`Increase the budget by at least ${formatINR(Math.ceil(gap / (1 - CONTINGENCY_RATE) / 100) * 100)} to cover the cheapest complete package.`);
    // Which optional service would close the gap?
    for (const c of cats) {
      if (c === "venue" || c === "catering") continue;
      const without = minimumCost - Math.min(...candidates[c]!.map((o) => o.cost));
      if (without <= netBudget) suggestions.push(`Or drop ${CATEGORY_LABELS[c].toLowerCase()}, which brings the cheapest package to ${formatINR(without)}.`);
    }
    const perGuest = candidates.catering?.length ? Math.min(...candidates.catering.map((o) => o.components[0].unitPrice)) : 0;
    if (perGuest > 0) {
      const fewer = Math.ceil(gap / (perGuest * 1.05));
      suggestions.push(`Or reduce the guest list by about ${fewer} people, which saves roughly ${formatINR(fewer * perGuest * 1.05)} on catering.`);
    }
  }

  const reference = (balanced ?? essential).items;
  const redistribution = allocation
    .filter((a) => cats.includes(a.category))
    .map((a) => {
      const actual = reference.find((o) => o.category === a.category)?.cost ?? 0;
      return { category: a.category, allocated: a.allocated, actual, delta: actual - a.allocated };
    });

  return { packages, recommendedTier: balanced ? "balanced" : "essential", feasibility: { feasible, minimumCost, suggestions }, redistribution };
}

export async function runBudgetAllocation(req: EventRequirements, ctx: AgentContext, rate = CONTINGENCY_RATE) {
  ctx.log("budget", "start", `Allocating ${formatINR(req.budget)} across ${req.services.length} services with a ${Math.round(rate * 100)}% contingency`);
  await ctx.pause();
  const result = allocateBudget(req, rate);
  ctx.log("budget", "result", `Reserved ${formatINR(result.contingency)} contingency, ${formatINR(result.net)} available for vendors`, {
    allocation: result.lines.map((l) => ({ category: l.category, allocated: l.allocated, share: `${Math.round(l.share * 100)}%` })),
  });
  ctx.memory.set("budget.allocation", Object.fromEntries(result.lines.map((l) => [l.category, l.allocated])), "budget");
  ctx.memory.set("budget.contingency", result.contingency, "budget");
  return result;
}

export async function runBudgetOptimisation(req: EventRequirements, ctx: AgentContext, candidates: Partial<Record<Category, PlanOption[]>>, allocation: BudgetAllocationLine[], netBudget: number) {
  const combos = req.services.reduce((p, c) => p * Math.max(1, candidates[c]?.length ?? 1), 1);
  ctx.log("budget", "start", `Optimising ${combos.toLocaleString("en-IN")} vendor combinations against a ${formatINR(netBudget)} cap`);
  await ctx.pause();
  const outcome = buildPackages(req, candidates, allocation, netBudget);
  const rec = outcome.packages.find((p) => p.tier === outcome.recommendedTier);
  if (!outcome.feasibility.feasible) {
    ctx.log("budget", "warning", `Cheapest complete package costs ${formatINR(outcome.feasibility.minimumCost)}, above the ${formatINR(netBudget)} vendor budget`, outcome.feasibility);
  }
  const moved = outcome.redistribution.filter((r) => Math.abs(r.delta) >= 500);
  if (moved.length) {
    const freed = moved.filter((r) => r.delta < 0);
    const used = moved.filter((r) => r.delta > 0);
    ctx.log("budget", "result", `Redistributed funds: ${freed.map((r) => `${CATEGORY_LABELS[r.category]} freed ${formatINR(-r.delta)}`).join(", ") || "none freed"}${used.length ? `; ${used.map((r) => `${CATEGORY_LABELS[r.category]} received ${formatINR(r.delta)}`).join(", ")}` : ""}`, outcome.redistribution);
  }
  if (rec) {
    ctx.log("budget", "result", `${rec.label}: ${formatINR(rec.total)} (quality ${rec.quality}/100), ${rec.headroom >= 0 ? `${formatINR(rec.headroom)} left including contingency` : `${formatINR(-rec.headroom)} over budget`}`, {
      packages: outcome.packages.map((p) => ({ tier: p.tier, total: p.total, quality: p.quality, withinBudget: p.withinBudget })),
    });
    ctx.memory.set("budget.recommended_total", rec.total, "budget");
  }
  return outcome;
}
