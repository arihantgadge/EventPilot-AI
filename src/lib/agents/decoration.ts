import { formatINR } from "../format";
import type { Listing } from "../repo/catalog";
import type { EventRequirements, EventType, PlanOption, ThemeRecommendation } from "../types";
import type { AgentContext } from "./context";
import { component, makeOption, shortlist } from "./options";
import { callTool } from "./tools";

const THEME_LIBRARY: Record<EventType, ThemeRecommendation[]> = {
  farewell: [
    { name: "Golden memories", palette: ["#C9962B", "#FBF7EF", "#3B1F4A"], ideas: ["Memory wall with batch photos", "Gold and ivory stage backdrop", "Handwritten wish jars on every table"], matchedTags: ["golden memories", "gold", "memories", "farewell"] },
    { name: "Retro polaroid", palette: ["#E86A33", "#F4E4C1", "#2B2B2B"], ideas: ["Polaroid strings of four years", "Cassette tape props", "Chalkboard quotes from teachers"], matchedTags: ["retro", "vintage", "memories"] },
    { name: "Bollywood night", palette: ["#B3122E", "#F2A516", "#1A1A1A"], ideas: ["Film poster walls", "Red carpet entry", "Filmy awards for the batch"], matchedTags: ["bollywood", "glamour"] },
  ],
  college_fest: [
    { name: "Neon carnival", palette: ["#7C3AED", "#22D3EE", "#111827"], ideas: ["Neon signage", "Game stalls", "Light tunnel entry"], matchedTags: ["fun", "bollywood", "retro"] },
    { name: "Bollywood night", palette: ["#B3122E", "#F2A516", "#1A1A1A"], ideas: ["Poster walls", "Marquee letters", "Dance off stage"], matchedTags: ["bollywood"] },
  ],
  wedding: [
    { name: "Royal marigold", palette: ["#F2A516", "#8B1E3F", "#FBF7EF"], ideas: ["Marigold strings", "Carved mandap", "Brass urli centrepieces"], matchedTags: ["royal", "mughal", "marigold", "traditional"] },
    { name: "Floral elegance", palette: ["#F4C2C2", "#FFFFFF", "#3E5641"], ideas: ["Fresh flower stage", "Floral aisle", "Candle centrepieces"], matchedTags: ["floral", "elegant", "classic"] },
  ],
  reception: [
    { name: "Floral elegance", palette: ["#F4C2C2", "#FFFFFF", "#3E5641"], ideas: ["Flower wall", "Champagne toast corner", "Soft uplighting"], matchedTags: ["floral", "elegant"] },
  ],
  engagement: [
    { name: "Pastel romance", palette: ["#F7CAD0", "#CDE7BE", "#FFFFFF"], ideas: ["Pastel drapes", "Ring ceremony arch", "Dessert table"], matchedTags: ["pastel", "minimal", "floral"] },
  ],
  birthday: [
    { name: "Confetti pop", palette: ["#FF6B6B", "#FFD93D", "#6BCB77"], ideas: ["Balloon arch", "Photo booth", "Cake table spotlight"], matchedTags: ["balloons", "fun", "colourful"] },
    { name: "Pastel minimal", palette: ["#F7CAD0", "#E2ECE9", "#FFFFFF"], ideas: ["Pastel drapes", "Neon name sign", "Dessert bar"], matchedTags: ["pastel", "minimal"] },
  ],
  corporate: [
    { name: "Brand forward", palette: ["#1E3A8A", "#F8FAFC", "#F2A516"], ideas: ["Step and repeat backdrop", "Branded podium", "Standees at registration"], matchedTags: ["corporate", "branded", "modern"] },
  ],
  conference: [
    { name: "Brand forward", palette: ["#1E3A8A", "#F8FAFC", "#F2A516"], ideas: ["Stage branding", "Wayfinding standees", "Sponsor wall"], matchedTags: ["corporate", "branded"] },
  ],
  baby_shower: [
    { name: "Pastel clouds", palette: ["#BDE0FE", "#FFC8DD", "#FFFFFF"], ideas: ["Cloud balloon garland", "Name reveal board", "Soft drapes"], matchedTags: ["pastel", "balloons", "minimal"] },
  ],
  other: [
    { name: "Warm celebration", palette: ["#F2A516", "#3B1F4A", "#FBF7EF"], ideas: ["Fairy light canopy", "Welcome signage", "Photo corner"], matchedTags: ["elegant", "fun", "modern"] },
  ],
};

export function themeOptions(eventType: EventType, requested: string | null): ThemeRecommendation[] {
  const base = THEME_LIBRARY[eventType] ?? THEME_LIBRARY.other;
  if (!requested) return base;
  const words = requested.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2);
  const custom: ThemeRecommendation = {
    name: requested.replace(/\b\w/g, (c) => c.toUpperCase()),
    palette: base[0].palette,
    ideas: [`${requested} styled stage backdrop`, `${requested} table styling`, "Themed photo corner"],
    matchedTags: words,
  };
  return [custom, ...base];
}

export interface DecorationResult {
  options: PlanOption[];
  theme: ThemeRecommendation | null;
}

export async function runDecorationAgent(req: EventRequirements, ctx: AgentContext): Promise<DecorationResult> {
  const themes = themeOptions(req.eventType, req.theme);
  ctx.log("decoration", "start", `Evaluating ${themes.length} theme directions for a ${req.eventType.replace("_", " ")}`);
  await ctx.pause();
  const found = (await callTool("search_vendors", { category: "decoration", city: req.city, date: req.date, limit: 40 }, ctx, "decoration")) as {
    results: (Listing & { availability: { available: boolean; reason: string | null } })[];
  };

  // Pick the theme with the strongest support among available decor packages.
  let best: { theme: ThemeRecommendation; support: number } | null = null;
  for (const t of themes) {
    const support = found.results.filter((l) => l.availability.available && ((l.attributes.themes as string[]) ?? []).some((tag) => t.matchedTags.some((m) => tag.includes(m) || m.includes(tag)))).length;
    if (!best || support > best.support) best = { theme: t, support };
  }
  const theme = best?.theme ?? themes[0] ?? null;

  const options: PlanOption[] = [];
  for (const l of found.results) {
    if (!l.availability.available) continue;
    const a = l.attributes as { themes?: string[]; suits?: string[]; setup_hours?: number; includes?: string[] };
    const suits = (a.suits ?? []).includes(req.eventType);
    const tagHits = theme ? (a.themes ?? []).filter((tag) => theme.matchedTags.some((m) => tag.includes(m) || m.includes(tag))).length : 0;
    if (!suits && tagHits === 0) continue;
    const fit = Math.min(1, (suits ? 0.5 : 0.15) + Math.min(tagHits, 2) * 0.25);
    const comp = component(l, 1);
    options.push(makeOption({
      category: "decoration",
      lead: l,
      components: [comp],
      fit,
      facts: [`Includes ${(a.includes ?? []).join(", ")}`, `Setup time ${a.setup_hours ?? 3} hours`, suits ? `Designed for ${req.eventType.replace("_", " ")} events` : "Adaptable theme"],
      rationale: `${l.title} by ${l.vendor_name}${tagHits ? `, matches the ${theme?.name} theme` : ""} for ${formatINR(comp.lineTotal)}.`,
    }));
  }
  const list = shortlist(options);
  ctx.log("decoration", "result", theme ? `Recommended theme "${theme.name}" with ${list.length} matching decor packages` : "No decor packages available", {
    theme: theme?.name, alternatives: themes.slice(1).map((t) => t.name),
    shortlisted: list.map((o) => ({ vendor: o.vendorName, title: o.title, cost: o.cost, fit: o.fit })),
  });
  if (theme) ctx.memory.set("decoration.theme", theme.name, "decoration");
  return { options: list, theme };
}
