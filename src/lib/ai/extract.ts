import { today } from "../dates";
import {
  CATEGORIES, DIETS, EVENT_TYPES, LANGUAGES, RequirementChangeSchema, RequirementsSchema,
  type EventRequirements, type RequirementChange,
} from "../types";
import { AIUnavailable, generateJSON, isAIEnabled } from "./client";
import { applyChange, parseChange, parseEventRequest } from "./demo-parser";

const nullable = (schema: Record<string, unknown>) => ({ anyOf: [schema, { type: "null" }] });

const REQUIREMENTS_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "eventType", "city", "date", "startTime", "durationHours", "guestCount", "budget", "dietary", "services", "theme", "notes", "language", "assumptions"],
  properties: {
    title: { type: "string", description: "Short event title, e.g. 'Farewell party for 200 students'" },
    eventType: { type: "string", enum: [...EVENT_TYPES] },
    city: { type: "string", description: "City in India; default to the user's city if not stated" },
    date: { type: "string", description: "Event date as YYYY-MM-DD, resolved from relative phrases using today's date" },
    startTime: { type: "string", description: "24h HH:MM, default 18:00" },
    durationHours: { type: "number" },
    guestCount: { type: "integer" },
    budget: { type: "integer", description: "Total budget in INR" },
    dietary: { type: "string", enum: [...DIETS] },
    services: { type: "array", items: { type: "string", enum: [...CATEGORIES] } },
    theme: nullable({ type: "string" }),
    notes: nullable({ type: "string" }),
    language: { type: "string", enum: [...LANGUAGES], description: "Language the user wrote in: en, hi (Hindi) or mr (Marathi)" },
    assumptions: { type: "array", items: { type: "string" }, description: "Every value you had to assume because the user did not state it" },
  },
};

const SYSTEM = `You extract structured event requirements for an Indian event planning marketplace.
Users write in English, Hinglish, Hindi or Marathi. Resolve relative dates ("next Saturday", "अगले शनिवार") against the date given in the message.
Services must come from the allowed list: venue, catering, decoration, lighting, sound, photography, furniture, av (projectors and screens).
Only include services the user asked for or clearly implied. If a value is missing, choose a sensible default and record it in assumptions.
Budgets like "50k", "1.5 lakh" or "₹50,000" are rupees. Write the title in English.`;

export interface ExtractionResult {
  requirements: EventRequirements;
  assumptions: string[];
  source: "claude" | "demo";
  note?: string;
}

export async function extractRequirements(prompt: string, defaults: { city?: string; diet?: EventRequirements["dietary"] } = {}): Promise<ExtractionResult> {
  const base = today();
  if (isAIEnabled()) {
    try {
      const raw = await generateJSON({
        system: SYSTEM,
        user: `Today is ${base} (${new Date(`${base}T00:00:00`).toLocaleDateString("en-IN", { weekday: "long" })}). The user's default city is ${defaults.city ?? "Pune"} and default menu is ${defaults.diet ?? "veg"}.\n\nRequest:\n${prompt}`,
        schema: REQUIREMENTS_JSON_SCHEMA,
      }) as Record<string, unknown> & { assumptions: string[] };
      const { assumptions, ...rest } = raw;
      const requirements = RequirementsSchema.parse({ area: null, ...rest });
      return { requirements, assumptions: assumptions ?? [], source: "claude" };
    } catch (err) {
      const fallback = parseEventRequest(prompt, { city: defaults.city, today: base, diet: defaults.diet });
      return { ...fallback, source: "demo", note: `Claude was unavailable (${err instanceof AIUnavailable ? err.message : "error"}), used the built in parser.` };
    }
  }
  const parsed = parseEventRequest(prompt, { city: defaults.city, today: base, diet: defaults.diet });
  return { requirements: parsed.requirements, assumptions: parsed.assumptions, source: "demo" };
}

const CHANGE_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["guestCount", "budget", "date", "startTime", "durationHours", "dietary", "city", "theme", "eventType", "addServices", "removeServices", "described"],
  properties: {
    guestCount: nullable({ type: "integer" }),
    budget: nullable({ type: "integer" }),
    date: nullable({ type: "string", description: "YYYY-MM-DD" }),
    startTime: nullable({ type: "string", description: "HH:MM 24h" }),
    durationHours: nullable({ type: "number" }),
    dietary: nullable({ type: "string", enum: [...DIETS] }),
    city: nullable({ type: "string" }),
    theme: nullable({ type: "string" }),
    eventType: nullable({ type: "string", enum: [...EVENT_TYPES] }),
    addServices: { type: "array", items: { type: "string", enum: [...CATEGORIES] } },
    removeServices: { type: "array", items: { type: "string", enum: [...CATEGORIES] } },
    described: { type: "array", items: { type: "string" }, description: "Each change as a short phrase, e.g. 'Guests 200 → 250'" },
  },
};

export interface ChangeResult {
  next: EventRequirements;
  change: RequirementChange;
  described: string[];
  source: "claude" | "demo";
}

/** Understand a conversational modification. Returns null when the message contains no requirement change. */
export async function extractChange(instruction: string, current: EventRequirements): Promise<ChangeResult | null> {
  const base = today();
  if (isAIEnabled()) {
    try {
      const raw = await generateJSON({
        system: `You convert a user's change request into field updates for an existing event plan. Only set fields the user wants changed; use null for everything else. Relative amounts ("add 50 guests", "increase budget by 10k") must be applied to the current values. Users may write in English, Hindi or Marathi.`,
        user: `Today is ${base}. Current requirements:\n${JSON.stringify(current, null, 2)}\n\nChange request:\n${instruction}`,
        schema: CHANGE_JSON_SCHEMA,
      }) as Record<string, unknown> & { described: string[] };
      const { described, ...fields } = raw;
      const clean = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== null && !(Array.isArray(v) && v.length === 0)));
      const change = RequirementChangeSchema.parse(clean);
      if (Object.keys(change).length === 0) return null;
      return { next: RequirementsSchema.parse(applyChange(current, change)), change, described: described?.length ? described : Object.keys(change), source: "claude" };
    } catch {
      // fall through to the rule based parser
    }
  }
  const parsed = parseChange(instruction, current, base);
  if (!parsed) return null;
  return { next: RequirementsSchema.parse(applyChange(current, parsed.change)), change: parsed.change, described: parsed.described, source: "demo" };
}
