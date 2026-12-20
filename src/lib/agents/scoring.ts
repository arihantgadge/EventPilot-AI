import type { Category } from "../types";

export const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
export const round = (n: number, d = 3) => Math.round(n * 10 ** d) / 10 ** d;

/** Quality of an option, 0..1: vendor rating, delivery reliability and how well it fits this event. */
export function qualityScore(rating: number, reliability: number, fit: number): number {
  const r = clamp01((rating - 3.5) / 1.5);
  const rel = clamp01((reliability - 0.85) / 0.15);
  return round(0.55 * r + 0.2 * rel + 0.25 * clamp01(fit));
}

/** How much each category contributes to the overall package quality. */
export const CATEGORY_IMPORTANCE: Record<Category, number> = {
  venue: 1.2,
  catering: 1.5,
  decoration: 0.8,
  lighting: 0.6,
  sound: 0.7,
  photography: 0.7,
  furniture: 0.4,
  av: 0.5,
};

/** Base budget weights; adjusted per event type in the Budget Agent. */
export const BASE_WEIGHTS: Record<Category, number> = {
  venue: 26,
  catering: 44,
  decoration: 10,
  lighting: 6,
  sound: 7,
  photography: 8,
  furniture: 5,
  av: 4,
};
