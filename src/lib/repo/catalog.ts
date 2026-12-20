import { all, get, json, type SqlValue } from "../db";
import type { Category } from "../types";

export interface Vendor {
  id: number;
  user_id: number | null;
  name: string;
  slug: string;
  category: Category;
  city: string;
  area: string;
  rating: number;
  reviews_count: number;
  reliability: number;
  response_hours: number;
  negotiation_flex: number;
  description: string;
  image: string;
  verified: number;
  established: number | null;
  phone: string | null;
  tags: string[];
}

export interface Listing {
  id: number;
  vendor_id: number;
  category: Category;
  kind: "venue" | "service" | "package" | "rental" | "product";
  title: string;
  description: string;
  price: number;
  unit: "event" | "plate" | "day" | "unit" | "set" | "pair";
  min_qty: number;
  capacity_min: number | null;
  capacity_max: number | null;
  stock: number | null;
  deposit: number;
  attributes: Record<string, unknown>;
  image: string;
  active: number;
  vendor_name: string;
  vendor_slug: string;
  vendor_city: string;
  vendor_area: string;
  vendor_rating: number;
  vendor_reliability: number;
  vendor_reviews: number;
  vendor_flex: number;
  vendor_user_id: number | null;
}

type VendorRow = Omit<Vendor, "tags"> & { tags: string };
type ListingRow = Omit<Listing, "attributes"> & { attributes: string };

const LISTING_SELECT = `
  SELECT l.*, v.name AS vendor_name, v.slug AS vendor_slug, v.city AS vendor_city, v.area AS vendor_area,
         v.rating AS vendor_rating, v.reliability AS vendor_reliability, v.reviews_count AS vendor_reviews,
         v.negotiation_flex AS vendor_flex, v.user_id AS vendor_user_id
  FROM listings l JOIN vendors v ON v.id = l.vendor_id`;

export function toVendor(row: VendorRow): Vendor {
  return { ...row, tags: json<string[]>(row.tags, []) };
}

export function toListing(row: ListingRow): Listing {
  return { ...row, attributes: json<Record<string, unknown>>(row.attributes, {}) };
}

export interface ListingFilter {
  category?: Category | Category[];
  city?: string;
  kind?: Listing["kind"] | Listing["kind"][];
  vendorId?: number;
  q?: string;
  maxPrice?: number;
  minCapacity?: number;
  includeInactive?: boolean;
  sort?: "price_asc" | "price_desc" | "rating" | "relevance";
  limit?: number;
}

export function listListings(f: ListingFilter = {}): Listing[] {
  const where: string[] = [];
  const params: SqlValue[] = [];
  if (!f.includeInactive) where.push("l.active = 1");
  if (f.category) {
    const cats = Array.isArray(f.category) ? f.category : [f.category];
    where.push(`l.category IN (${cats.map(() => "?").join(",")})`);
    params.push(...cats);
  }
  if (f.kind) {
    const kinds = Array.isArray(f.kind) ? f.kind : [f.kind];
    where.push(`l.kind IN (${kinds.map(() => "?").join(",")})`);
    params.push(...kinds);
  }
  if (f.city) { where.push("lower(v.city) = lower(?)"); params.push(f.city); }
  if (f.vendorId) { where.push("l.vendor_id = ?"); params.push(f.vendorId); }
  if (f.maxPrice) { where.push("l.price <= ?"); params.push(f.maxPrice); }
  if (f.minCapacity) { where.push("(l.capacity_max IS NULL OR l.capacity_max >= ?)"); params.push(f.minCapacity); }
  if (f.q) {
    where.push("(lower(l.title) LIKE ? OR lower(l.description) LIKE ? OR lower(v.name) LIKE ? OR lower(l.attributes) LIKE ?)");
    const like = `%${f.q.toLowerCase()}%`;
    params.push(like, like, like, like);
  }
  const order =
    f.sort === "price_asc" ? "l.price ASC" :
    f.sort === "price_desc" ? "l.price DESC" :
    f.sort === "rating" ? "v.rating DESC, l.price ASC" :
    "v.rating DESC, l.id ASC";
  const sql = `${LISTING_SELECT} ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY ${order} ${f.limit ? `LIMIT ${Math.floor(f.limit)}` : ""}`;
  return all<ListingRow>(sql, ...params).map(toListing);
}

export function getListing(id: number): Listing | null {
  const row = get<ListingRow>(`${LISTING_SELECT} WHERE l.id = ?`, id);
  return row ? toListing(row) : null;
}

export interface VendorFilter {
  category?: Category;
  city?: string;
  q?: string;
  minRating?: number;
  sort?: "rating" | "price" | "reviews";
}

export function listVendors(f: VendorFilter = {}): (Vendor & { min_price: number; listing_count: number; price_unit: string })[] {
  const where: string[] = [];
  const params: SqlValue[] = [];
  if (f.category) { where.push("v.category = ?"); params.push(f.category); }
  if (f.city) { where.push("lower(v.city) = lower(?)"); params.push(f.city); }
  if (f.minRating) { where.push("v.rating >= ?"); params.push(f.minRating); }
  if (f.q) {
    where.push("(lower(v.name) LIKE ? OR lower(v.description) LIKE ? OR lower(v.tags) LIKE ? OR lower(v.area) LIKE ?)");
    const like = `%${f.q.toLowerCase()}%`;
    params.push(like, like, like, like);
  }
  const order = f.sort === "price" ? "min_price ASC" : f.sort === "reviews" ? "v.reviews_count DESC" : "v.rating DESC, v.reviews_count DESC";
  const rows = all<VendorRow & { min_price: number; listing_count: number; price_unit: string }>(
    `SELECT v.*, MIN(l.price) AS min_price, COUNT(l.id) AS listing_count,
            (SELECT unit FROM listings WHERE vendor_id = v.id AND active = 1 ORDER BY price ASC LIMIT 1) AS price_unit
     FROM vendors v LEFT JOIN listings l ON l.vendor_id = v.id AND l.active = 1
     ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
     GROUP BY v.id ORDER BY ${order}`,
    ...params,
  );
  return rows.map((r) => ({ ...toVendor(r), min_price: r.min_price, listing_count: r.listing_count, price_unit: r.price_unit }));
}

export function getVendor(id: number): Vendor | null {
  const row = get<VendorRow>("SELECT * FROM vendors WHERE id = ?", id);
  return row ? toVendor(row) : null;
}

export function getVendorBySlug(slug: string): Vendor | null {
  const row = get<VendorRow>("SELECT * FROM vendors WHERE slug = ?", slug);
  return row ? toVendor(row) : null;
}

export function getVendorForUser(userId: number): Vendor | null {
  const row = get<VendorRow>("SELECT * FROM vendors WHERE user_id = ? ORDER BY id LIMIT 1", userId);
  return row ? toVendor(row) : null;
}

export function vendorReviews(vendorId: number) {
  return all<{ id: number; author: string; rating: number; body: string; event_type: string | null; created_at: string }>(
    "SELECT * FROM reviews WHERE vendor_id = ? ORDER BY created_at DESC",
    vendorId,
  );
}

// ───────────── Availability ─────────────

export function isBlackedOut(vendorId: number, listingId: number, date: string): string | null {
  const row = get<{ reason: string }>(
    "SELECT reason FROM blackout_dates WHERE vendor_id = ? AND (listing_id IS NULL OR listing_id = ?) AND date = ? LIMIT 1",
    vendorId, listingId, date,
  );
  return row?.reason ?? null;
}

/** Units of a listing already committed on a date by confirmed bookings (optionally excluding one event). */
export function reservedQuantity(listingId: number, date: string, excludeEventId?: number): number {
  const row = get<{ qty: number | null }>(
    `SELECT SUM(quantity) AS qty FROM order_items
     WHERE listing_id = ? AND date = ? AND status = 'confirmed' ${excludeEventId ? "AND (event_id IS NULL OR event_id != ?)" : ""}`,
    ...(excludeEventId ? [listingId, date, excludeEventId] : [listingId, date]),
  );
  return row?.qty ?? 0;
}

export interface Availability {
  available: boolean;
  reason: string | null;
  remaining: number | null;
}

/**
 * Venues and stocked rentals are exclusive resources; menus and services
 * without stock are limited only by vendor blackout dates.
 */
export function checkAvailability(listing: Listing, date: string, quantity = 1, excludeEventId?: number): Availability {
  const blackout = isBlackedOut(listing.vendor_id, listing.id, date);
  if (blackout) return { available: false, reason: blackout, remaining: 0 };
  if (listing.kind === "venue") {
    const taken = reservedQuantity(listing.id, date, excludeEventId);
    return taken > 0 ? { available: false, reason: "Already booked for this date", remaining: 0 } : { available: true, reason: null, remaining: 1 };
  }
  if (listing.stock != null) {
    const remaining = listing.stock - reservedQuantity(listing.id, date, excludeEventId);
    if (remaining < quantity) {
      return { available: false, reason: `Only ${Math.max(remaining, 0)} of ${listing.stock} left on this date`, remaining: Math.max(remaining, 0) };
    }
    return { available: true, reason: null, remaining };
  }
  return { available: true, reason: null, remaining: null };
}

/** Statistics on comparable listings, used by the Negotiation Agent and quotation analysis. */
export function marketStats(category: Category, city: string, unit: string, extra?: (l: Listing) => boolean) {
  const prices = listListings({ category, city })
    .filter((l) => l.unit === unit && (!extra || extra(l)))
    .map((l) => l.price)
    .sort((a, b) => a - b);
  if (prices.length === 0) return null;
  const mid = Math.floor(prices.length / 2);
  const median = prices.length % 2 ? prices[mid] : Math.round((prices[mid - 1] + prices[mid]) / 2);
  return { count: prices.length, low: prices[0], high: prices[prices.length - 1], median, mean: Math.round(prices.reduce((a, b) => a + b, 0) / prices.length) };
}
