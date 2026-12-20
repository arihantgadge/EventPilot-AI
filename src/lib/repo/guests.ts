import crypto from "node:crypto";
import { all, get, run, tx } from "../db";
import { ApiError } from "../errors";

export interface Guest {
  id: number;
  event_id: number;
  name: string;
  email: string | null;
  phone: string | null;
  group_name: string;
  rsvp: "pending" | "yes" | "no" | "maybe";
  dietary: string;
  plus_ones: number;
  qr_token: string;
  invited_at: string | null;
  checked_in_at: string | null;
  created_at: string;
}

export function newQrToken() {
  return `EP-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
}

export function listGuests(eventId: number): Guest[] {
  return all<Guest>("SELECT * FROM guests WHERE event_id = ? ORDER BY name", eventId);
}

export function guestStats(guests: Guest[]) {
  const by = (r: Guest["rsvp"]) => guests.filter((g) => g.rsvp === r).length;
  const yes = guests.filter((g) => g.rsvp === "yes");
  return {
    total: guests.length,
    yes: by("yes"), no: by("no"), maybe: by("maybe"), pending: by("pending"),
    headcount: yes.reduce((s, g) => s + 1 + g.plus_ones, 0),
    checkedIn: guests.filter((g) => g.checked_in_at).length,
    checkedInHeadcount: guests.filter((g) => g.checked_in_at).reduce((s, g) => s + 1 + g.plus_ones, 0),
    invited: guests.filter((g) => g.invited_at).length,
    dietary: Object.fromEntries([...new Set(yes.map((g) => g.dietary))].map((d) => [d, yes.filter((g) => g.dietary === d).length])),
  };
}

export function addGuests(eventId: number, rows: { name: string; email?: string | null; phone?: string | null; group?: string; dietary?: string; plusOnes?: number }[]) {
  return tx(() => rows.map((r) => run(
    "INSERT INTO guests (event_id, name, email, phone, group_name, dietary, plus_ones, qr_token) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    eventId, r.name.trim(), r.email?.trim() || null, r.phone?.trim() || null, r.group?.trim() || "General", r.dietary ?? "veg", Math.max(0, Math.min(5, r.plusOnes ?? 0)), newQrToken(),
  ).lastId));
}

/** Parses "Name, email, phone, group" lines pasted from a spreadsheet. */
export function parseGuestCsv(text: string) {
  return text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
    .filter((line, i) => !(i === 0 && /^name\b/i.test(line)))
    .map((line) => {
      const [name, email, phone, group] = line.split(/[,\t;]/).map((s) => s?.trim());
      return { name, email: email && /@/.test(email) ? email : null, phone: phone || null, group: group || "General" };
    })
    .filter((r) => r.name && r.name.length >= 2);
}

export function getGuestByToken(token: string) {
  return get<Guest>("SELECT * FROM guests WHERE qr_token = ?", token.trim().toUpperCase());
}

export function checkIn(eventId: number, token: string) {
  const guest = getGuestByToken(token);
  if (!guest || guest.event_id !== eventId) throw new ApiError(404, "This QR code does not belong to this event.");
  if (guest.checked_in_at) return { guest, already: true };
  run("UPDATE guests SET checked_in_at = datetime('now'), rsvp = CASE WHEN rsvp = 'pending' THEN 'yes' ELSE rsvp END WHERE id = ?", guest.id);
  return { guest: { ...guest, checked_in_at: new Date().toISOString() }, already: false };
}
