/** Date helpers that work on local calendar dates (YYYY-MM-DD) without timezone drift. */

export function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function parseISODate(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(iso: string, days: number): string {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export function today(): string {
  return toISODate(new Date());
}

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

/** "next saturday" → the first Saturday strictly after today (if today is Saturday, a week later). */
export function nextWeekday(weekday: string, from: string = today()): string {
  const idx = WEEKDAYS.indexOf(weekday.toLowerCase());
  if (idx < 0) throw new Error(`Unknown weekday ${weekday}`);
  const d = parseISODate(from);
  let delta = (idx - d.getDay() + 7) % 7;
  if (delta === 0) delta = 7;
  d.setDate(d.getDate() + delta);
  return toISODate(d);
}

export function weekdayIndex(name: string): number {
  return WEEKDAYS.indexOf(name.toLowerCase());
}

export function daysBetween(a: string, b: string): number {
  return Math.round((parseISODate(b).getTime() - parseISODate(a).getTime()) / 86400000);
}

/** Combine a date and HH:MM plus an hour offset into "YYYY-MM-DDTHH:MM". */
export function at(date: string, hhmm: string, offsetHours = 0): string {
  const [h, m] = hhmm.split(":").map(Number);
  const d = parseISODate(date);
  d.setHours(h, m, 0, 0);
  d.setMinutes(d.getMinutes() + Math.round(offsetHours * 60));
  return `${toISODate(d)}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function minutesOf(isoLocal: string): number {
  const [date, time] = isoLocal.split("T");
  const base = parseISODate(date).getTime() / 60000;
  const [h, m] = time.split(":").map(Number);
  return base + h * 60 + m;
}

export function timeOf(isoLocal: string): string {
  return isoLocal.split("T")[1] ?? "00:00";
}

export function monthMatrix(year: number, month: number): string[][] {
  // Weeks start on Monday.
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7;
  const start = new Date(year, month, 1 - offset);
  const weeks: string[][] = [];
  for (let w = 0; w < 6; w++) {
    const week: string[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + w * 7 + i);
      week.push(toISODate(d));
    }
    weeks.push(week);
  }
  return weeks;
}
