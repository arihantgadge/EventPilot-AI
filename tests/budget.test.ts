import { describe, expect, it } from "vitest";
import { allocateBudget, contingencyFor, optimise } from "@/lib/agents/budget";
import type { Category, PlanOption } from "@/lib/types";

const opt = (category: Category, cost: number, quality: number): PlanOption => ({
  category, cost, quality, vendorId: cost, vendorName: `${category}-${cost}`, vendorSlug: "", vendorRating: 4, title: "", image: "", components: [], deposit: 0, fit: 1, rationale: "", facts: [],
});

describe("Budget Agent", () => {
  it("holds back a 5% contingency (minimum ₹1,000) and allocates the rest exactly", () => {
    expect(contingencyFor(50000)).toBe(2500);
    expect(contingencyFor(10000)).toBe(1000);
    const a = allocateBudget({ budget: 50000, eventType: "farewell", services: ["venue", "catering", "decoration", "lighting", "sound"] });
    expect(a.net).toBe(47500);
    expect(a.lines.reduce((s, l) => s + l.allocated, 0)).toBe(47500);
    expect(a.lines.find((l) => l.category === "catering")!.allocated).toBeGreaterThan(a.lines.find((l) => l.category === "venue")!.allocated);
  });

  it("weights categories by event type", () => {
    const wedding = allocateBudget({ budget: 100000, eventType: "wedding", services: ["venue", "decoration"] });
    const birthday = allocateBudget({ budget: 100000, eventType: "corporate", services: ["venue", "decoration"] });
    expect(wedding.lines[1].share).toBeGreaterThan(birthday.lines[1].share);
  });

  const groups = [
    [opt("venue", 10000, 0.5), opt("venue", 18000, 0.9)],
    [opt("catering", 20000, 0.4), opt("catering", 30000, 0.95)],
  ];

  it("finds the cheapest complete package", () => {
    const c = optimise(groups, Infinity, "min_cost")!;
    expect(c.total).toBe(30000);
  });

  it("maximises weighted quality under the cap, preferring catering (higher importance)", () => {
    const c = optimise(groups, 40000, "max_quality")!;
    // 18000+20000 (venue upgrade) vs 10000+30000 (catering upgrade): catering weight 1.5 > venue 1.2
    expect(c.items.map((i) => i.cost)).toEqual([10000, 30000]);
    expect(optimise(groups, 48000, "max_quality")!.total).toBe(48000);
  });

  it("returns null when nothing fits", () => {
    expect(optimise(groups, 25000, "max_quality")).toBeNull();
  });
});
