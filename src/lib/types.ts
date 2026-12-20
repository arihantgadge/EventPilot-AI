import { z } from "zod";

export const CATEGORIES = ["venue", "catering", "decoration", "lighting", "sound", "photography", "furniture", "av"] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABELS: Record<Category, string> = {
  venue: "Venue",
  catering: "Catering",
  decoration: "Decoration",
  lighting: "Lighting",
  sound: "Sound",
  photography: "Photography",
  furniture: "Furniture",
  av: "Projector & AV",
};

export const EVENT_TYPES = [
  "farewell", "wedding", "reception", "engagement", "birthday", "corporate",
  "conference", "college_fest", "baby_shower", "other",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const EVENT_TYPE_LABELS: Record<EventType, string> = {
  farewell: "Farewell party",
  wedding: "Wedding",
  reception: "Reception",
  engagement: "Engagement",
  birthday: "Birthday party",
  corporate: "Corporate event",
  conference: "Conference",
  college_fest: "College fest",
  baby_shower: "Baby shower",
  other: "Celebration",
};

export const DIETS = ["veg", "jain", "vegan", "non_veg", "mixed"] as const;
export type Diet = (typeof DIETS)[number];
export const DIET_LABELS: Record<Diet, string> = {
  veg: "Vegetarian",
  jain: "Jain",
  vegan: "Vegan",
  non_veg: "Non vegetarian",
  mixed: "Veg and non veg",
};

export const LANGUAGES = ["en", "hi", "mr"] as const;
export type Language = (typeof LANGUAGES)[number];

export const CITIES = ["Pune", "Mumbai", "Bengaluru"] as const;

export const RequirementsSchema = z.object({
  title: z.string().min(2).max(120),
  eventType: z.enum(EVENT_TYPES),
  city: z.string().min(2),
  area: z.string().nullable().default(null),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/).default("18:00"),
  durationHours: z.number().min(1).max(16).default(5),
  guestCount: z.number().int().min(5).max(5000),
  budget: z.number().int().min(1000).max(100_000_000),
  dietary: z.enum(DIETS).default("veg"),
  services: z.array(z.enum(CATEGORIES)).min(1),
  theme: z.string().nullable().default(null),
  notes: z.string().nullable().default(null),
  language: z.enum(LANGUAGES).default("en"),
});
export type EventRequirements = z.infer<typeof RequirementsSchema>;

/** A partial change to requirements extracted from conversation. */
export const RequirementChangeSchema = RequirementsSchema.partial().extend({
  addServices: z.array(z.enum(CATEGORIES)).optional(),
  removeServices: z.array(z.enum(CATEGORIES)).optional(),
});
export type RequirementChange = z.infer<typeof RequirementChangeSchema>;

export type AgentName =
  | "orchestrator" | "budget" | "venue" | "catering" | "decoration"
  | "rental" | "negotiation" | "scheduling" | "monitoring";

export const AGENTS: { id: Exclude<AgentName, "orchestrator">; name: string; role: string }[] = [
  { id: "budget", name: "Budget Agent", role: "Allocates funds and prevents overspending" },
  { id: "venue", name: "Venue Agent", role: "Matches capacity, location, availability and price" },
  { id: "catering", name: "Catering Agent", role: "Compares menus, diets, quantities and per plate cost" },
  { id: "decoration", name: "Decoration Agent", role: "Recommends themes and decoration packages" },
  { id: "rental", name: "Rental Agent", role: "Builds sound, lighting, AV, furniture and camera bundles" },
  { id: "negotiation", name: "Negotiation Agent", role: "Analyses quotations and drafts counteroffers" },
  { id: "scheduling", name: "Scheduling Agent", role: "Builds the timeline and detects conflicts" },
  { id: "monitoring", name: "Monitoring Agent", role: "Watches cancellations, stock and price changes" },
];

export interface PlanComponent {
  listingId: number;
  title: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  days: number;
  lineTotal: number;
  deposit: number;
}

export interface PlanOption {
  category: Category;
  vendorId: number;
  vendorName: string;
  vendorSlug: string;
  vendorRating: number;
  title: string;
  image: string;
  components: PlanComponent[];
  cost: number;
  deposit: number;
  quality: number; // 0..1
  fit: number; // 0..1
  rationale: string;
  facts: string[];
}

export type Tier = "essential" | "balanced" | "premium";

export interface PlanPackage {
  tier: Tier;
  label: string;
  items: PlanOption[];
  total: number;
  deposit: number;
  quality: number; // 0..100
  withinBudget: boolean;
  overBy: number;
  headroom: number;
}

export interface NegotiationOpportunity {
  category: Category;
  vendorId: number;
  vendorName: string;
  listingId: number;
  currentPrice: number;
  unit: string;
  marketMedian: number;
  marketLow: number;
  targetPrice: number;
  quantity: number;
  potentialSaving: number;
  reason: string;
  draft: string;
}

export interface ScheduleTask {
  title: string;
  phase: "preparation" | "setup" | "program" | "teardown";
  startsAt: string; // ISO local "YYYY-MM-DDTHH:MM"
  endsAt: string;
  owner: string;
  vendorId: number | null;
  conflict: string | null;
}

export interface ScheduleConflict {
  severity: "high" | "medium" | "low";
  title: string;
  detail: string;
  resolution: string;
}

export interface MonitoringCheck {
  check: string;
  status: "ok" | "warning" | "issue";
  detail: string;
}

export interface ThemeRecommendation {
  name: string;
  palette: string[];
  ideas: string[];
  matchedTags: string[];
}

export interface BudgetAllocationLine {
  category: Category;
  allocated: number;
  share: number;
}

export interface Plan {
  requirements: EventRequirements;
  allocation: BudgetAllocationLine[];
  contingency: number;
  netBudget: number;
  candidates: Partial<Record<Category, PlanOption[]>>;
  packages: PlanPackage[];
  recommendedTier: Tier;
  redistribution: { category: Category; allocated: number; actual: number; delta: number }[];
  negotiation: NegotiationOpportunity[];
  schedule: { tasks: ScheduleTask[]; conflicts: ScheduleConflict[] };
  monitoring: MonitoringCheck[];
  theme: ThemeRecommendation | null;
  contingencyPlans: { category: Category; primary: string; backup: string; backupCost: number; costDelta: number }[];
  warnings: string[];
  feasibility: { feasible: boolean; minimumCost: number; suggestions: string[] };
  summary: string;
  reusedAgents: string[];
  generatedAt: string;
}

export interface ActivityEvent {
  runId: string;
  agent: AgentName;
  kind: "start" | "tool" | "memory" | "result" | "warning" | "error" | "done";
  message: string;
  data?: unknown;
  at: string;
}
