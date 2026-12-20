import { all, get, run, tx } from "../db";
import { ApiError } from "../errors";
import { checkAvailability, getListing } from "./catalog";
import { getEvent } from "./events";

export interface CartLine {
  id: number;
  event_id: number | null;
  listing_id: number;
  quantity: number;
  days: number;
  unit_price: number;
  note: string | null;
  title: string;
  image: string;
  unit: string;
  price: number;
  deposit: number;
  min_qty: number;
  stock: number | null;
  category: string;
  kind: string;
  vendor_id: number;
  vendor_name: string;
  vendor_slug: string;
  event_title: string | null;
  event_date: string | null;
}

export function cartLines(userId: number): CartLine[] {
  return all<CartLine>(
    `SELECT c.id, c.event_id, c.listing_id, c.quantity, c.days, c.unit_price, c.note,
            l.title, l.image, l.unit, l.price, l.deposit, l.min_qty, l.stock, l.category, l.kind, l.vendor_id,
            v.name AS vendor_name, v.slug AS vendor_slug, e.title AS event_title, e.date AS event_date
     FROM cart_items c JOIN listings l ON l.id = c.listing_id JOIN vendors v ON v.id = l.vendor_id
     LEFT JOIN events e ON e.id = c.event_id
     WHERE c.user_id = ? ORDER BY c.event_id, v.name, c.id`,
    userId,
  );
}

export function cartTotals(lines: CartLine[]) {
  const subtotal = lines.reduce((s, l) => s + l.unit_price * l.quantity * l.days, 0);
  const deposits = lines.reduce((s, l) => s + l.deposit * l.quantity, 0);
  const platformFee = subtotal > 0 ? Math.min(499, Math.round(subtotal * 0.01)) : 0;
  const priceChanges = lines.filter((l) => l.price !== l.unit_price).length;
  return { subtotal, deposits, platformFee, total: subtotal + platformFee, payableNow: subtotal + platformFee + deposits, itemCount: lines.reduce((s, l) => s + 1, 0), priceChanges };
}

export function cartCount(userId: number): number {
  return get<{ c: number }>("SELECT COUNT(*) AS c FROM cart_items WHERE user_id = ?", userId)?.c ?? 0;
}

export function addToCart(userId: number, input: { listingId: number; quantity: number; eventId: number | null; days?: number; note?: string; mode?: "add" | "set" }) {
  const listing = getListing(input.listingId);
  if (!listing || !listing.active) throw new ApiError(404, "This listing is no longer available.");
  if (input.eventId) {
    const ev = getEvent(input.eventId);
    if (!ev || ev.organizer_id !== userId) throw new ApiError(403, "You do not have access to this event.");
  }
  const existing = get<{ id: number; quantity: number }>(
    "SELECT id, quantity FROM cart_items WHERE user_id = ? AND listing_id = ? AND event_id IS ?",
    userId, input.listingId, input.eventId,
  );
  const qty = Math.max(input.mode === "set" || !existing ? input.quantity : existing.quantity + input.quantity, listing.min_qty);
  if (listing.stock != null && qty > listing.stock) throw new ApiError(409, `Only ${listing.stock} available for ${listing.title}.`);
  if (existing) {
    run("UPDATE cart_items SET quantity = ?, days = ?, unit_price = ?, note = COALESCE(?, note) WHERE id = ?", qty, input.days ?? 1, listing.price, input.note ?? null, existing.id);
    return { id: existing.id, quantity: qty, listing: listing.title };
  }
  const id = run(
    "INSERT INTO cart_items (user_id, event_id, listing_id, quantity, days, unit_price, note) VALUES (?, ?, ?, ?, ?, ?, ?)",
    userId, input.eventId, input.listingId, qty, input.days ?? 1, listing.price, input.note ?? null,
  ).lastId;
  return { id, quantity: qty, listing: listing.title };
}

export function updateCartLine(userId: number, id: number, patch: { quantity?: number; days?: number; eventId?: number | null }) {
  const line = get<{ id: number; listing_id: number }>("SELECT id, listing_id FROM cart_items WHERE id = ? AND user_id = ?", id, userId);
  if (!line) throw new ApiError(404, "Cart item not found.");
  const listing = getListing(line.listing_id)!;
  if (patch.quantity !== undefined) {
    if (patch.quantity <= 0) return removeCartLine(userId, id);
    const qty = Math.max(patch.quantity, listing.min_qty);
    if (listing.stock != null && qty > listing.stock) throw new ApiError(409, `Only ${listing.stock} available.`);
    run("UPDATE cart_items SET quantity = ? WHERE id = ?", qty, id);
  }
  if (patch.days !== undefined) run("UPDATE cart_items SET days = ? WHERE id = ?", Math.max(1, Math.min(14, patch.days)), id);
  if (patch.eventId !== undefined) {
    if (patch.eventId) {
      const ev = getEvent(patch.eventId);
      if (!ev || ev.organizer_id !== userId) throw new ApiError(403, "You do not have access to this event.");
    }
    run("UPDATE cart_items SET event_id = ? WHERE id = ?", patch.eventId, id);
  }
  return { ok: true };
}

export function removeCartLine(userId: number, id: number) {
  run("DELETE FROM cart_items WHERE id = ? AND user_id = ?", id, userId);
  return { ok: true };
}

export function clearCart(userId: number, eventId?: number | null) {
  if (eventId === undefined) run("DELETE FROM cart_items WHERE user_id = ?", userId);
  else run("DELETE FROM cart_items WHERE user_id = ? AND event_id IS ?", userId, eventId);
}

/** Puts every component of a plan package into the cart for its event, replacing earlier package lines. */
export function addPackageToCart(userId: number, eventId: number, components: { listingId: number; quantity: number; days: number }[]) {
  return tx(() => {
    run("DELETE FROM cart_items WHERE user_id = ? AND event_id = ?", userId, eventId);
    for (const c of components) addToCart(userId, { listingId: c.listingId, quantity: c.quantity, eventId, days: c.days, mode: "set" });
    return cartCount(userId);
  });
}

export interface CheckoutIssue { lineId: number; title: string; reason: string }

export function validateCart(userId: number): CheckoutIssue[] {
  const issues: CheckoutIssue[] = [];
  for (const l of cartLines(userId)) {
    if (!l.event_id || !l.event_date) { issues.push({ lineId: l.id, title: l.title, reason: "Assign this item to an event so we know the date." }); continue; }
    const listing = getListing(l.listing_id)!;
    const avail = checkAvailability(listing, l.event_date, l.quantity, l.event_id);
    if (!avail.available) issues.push({ lineId: l.id, title: l.title, reason: avail.reason ?? "Unavailable on the event date." });
  }
  return issues;
}
