/**
 * Rule based understanding of event requests, used in demonstration mode (no API key).
 * Handles English, Hinglish, Hindi and Marathi phrasing for the fields the planner needs.
 */
import { addDays, nextWeekday, today, toISODate } from "../dates";
import { formatINR } from "../format";
import {
  CATEGORIES, EVENT_TYPE_LABELS, type Category, type Diet, type EventRequirements, type EventType, type Language, type RequirementChange,
} from "../types";

const DEVANAGARI_DIGITS = "०१२३४५६७८९";

export function normalise(text: string): string {
  return text
    .replace(/[०-९]/g, (d) => String(DEVANAGARI_DIGITS.indexOf(d)))
    .replace(/\u20b9/g, " ₹ ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function detectLanguage(text: string): Language {
  if (!/[\u0900-\u097F]/.test(text)) return "en";
  const marathi = /(आहे|च्या|साठी|पुढच्या|करा|आणि|मध्ये|पाहुणे|लोकांसाठी|शनिवारी|रविवारी|जेवण)/;
  return marathi.test(text) ? "mr" : "hi";
}

const CITY_ALIASES: [RegExp, string][] = [
  [/\bpune\b|पुणे|पुण्या/, "Pune"],
  [/\bmumbai\b|\bbombay\b|मुंबई/, "Mumbai"],
  [/\bbengaluru\b|\bbangalore\b|बेंगलुरु|बंगळुरू|बेंगलूरु/, "Bengaluru"],
];

const EVENT_KEYWORDS: [RegExp, EventType][] = [
  [/farewell|send ?off|विदाई|निरोप|फेयरवेल/, "farewell"],
  [/baby ?shower|godh ?bharai|गोद भराई|डोहाळे/, "baby_shower"],
  [/engagement|sagai|सगाई|साखरपुडा/, "engagement"],
  [/reception|रिसेप्शन/, "reception"],
  [/wedding|shaadi|shadi|marriage|शादी|विवाह|लग्न/, "wedding"],
  [/birthday|bday|जन्मदिन|वाढदिवस/, "birthday"],
  [/conference|summit|seminar|symposium|सम्मेलन|परिषद/, "conference"],
  [/corporate|office|offsite|team (?:dinner|party|outing)|company|annual day|कॉर्पोरेट/, "corporate"],
  [/\bfest\b|festival|cultural night|college event|फेस्ट/, "college_fest"],
];

const SERVICE_KEYWORDS: [RegExp, Category][] = [
  [/venue|hall|banquet|lawn|location|place|जगह|स्थान|हॉल|ठिकाण|जागा/, "venue"],
  [/cater|food|meal|dinner|lunch|buffet|khana|खाना|भोजन|जेवण|thali/, "catering"],
  [/decor|decoration|theme|सजावट|डेकोरेशन|सजावटी/, "decoration"],
  [/light|lighting|लाइट|रोषणाई|प्रकाश/, "lighting"],
  [/sound|speaker|\bdj\b|music|mic|audio|साउंड|स्पीकर|संगीत/, "sound"],
  [/photo|camera|video|फोटो|छायाचित्र/, "photography"],
  [/chair|table|furniture|seating|कुर्सी|खुर्च्या/, "furniture"],
  [/projector|screen|\bav\b|slideshow|presentation|प्रोजेक्टर/, "av"],
];

const WEEKDAY_WORDS: [RegExp, string][] = [
  [/monday|सोमवार/, "monday"], [/tuesday|मंगलवार|मंगळवार/, "tuesday"], [/wednesday|बुधवार/, "wednesday"],
  [/thursday|गुरुवार|गुरूवार/, "thursday"], [/friday|शुक्रवार/, "friday"], [/saturday|शनिवार/, "saturday"], [/sunday|रविवार/, "sunday"],
];

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function amount(numStr: string, unit?: string): number {
  const n = parseFloat(numStr.replace(/,/g, ""));
  if (Number.isNaN(n)) return NaN;
  const u = (unit ?? "").toLowerCase();
  if (/^(k|thousand|हजार|हज़ार)$/.test(u)) return Math.round(n * 1000);
  if (/^(l|lakh|lakhs|lac|lacs|लाख)$/.test(u)) return Math.round(n * 100000);
  if (/^(cr|crore|करोड़|कोटी)$/.test(u)) return Math.round(n * 10000000);
  return Math.round(n);
}

export function parseBudget(t: string): number | null {
  const unit = "(k|thousand|lakhs?|lacs?|l|cr|crore|हजार|हज़ार|लाख|करोड़|कोटी)?";
  const patterns = [
    new RegExp(`(?:₹|rs\\.?|inr|rupees)\\s*([\\d,]+(?:\\.\\d+)?)\\s*${unit}(?![a-z])`),
    new RegExp(`(?:budget|within|under|upto|up to|max(?:imum)?|बजट|बजेट)\\s*(?:of|is|:)?\\s*(?:₹|rs\\.?|inr|[^\\d\\sa-z]{1,3})?\\s*([\\d,]+(?:\\.\\d+)?)\\s*${unit}(?![a-z])`),
    new RegExp(`([\\d,]+(?:\\.\\d+)?)\\s*(k|lakhs?|lacs?|हजार|हज़ार|लाख)(?![a-z])`),
    new RegExp(`([\\d,]+(?:\\.\\d+)?)\\s*(?:rupees|रुपये|रुपए|रु)`),
  ];
  for (const p of patterns) {
    const m = t.match(p);
    if (m) {
      const v = amount(m[1], m[2]);
      if (v >= 1000) return v;
    }
  }
  return null;
}

const GUEST_NOUNS = "(?:students?|guests?|people|persons?|pax|attendees?|employees?|members?|delegates?|kids?|friends?|colleagues?|लोग|लोगों|लोगो|विद्यार्थी|छात्र|छात्रों|मेहमान|पाहुणे|पाहुण्यां[^\\s,]*|लोक|लोकांसाठी|जण)";

export function parseGuests(t: string): { count: number; noun: string } | null {
  const m = t.match(new RegExp(`(\\d[\\d,]*)\\s*${GUEST_NOUNS}`));
  if (m) return { count: parseInt(m[1].replace(/,/g, ""), 10), noun: nounFrom(m[0]) };
  const f = t.match(/for\s+(\d{2,5})(?!\s*(?:k|lakh|rs|₹|hours?|hrs?|pm|am))/);
  if (f) return { count: parseInt(f[1], 10), noun: "guests" };
  return null;
}

function nounFrom(s: string): string {
  if (/student|विद्यार्थी|छात्र/.test(s)) return "students";
  if (/employee|colleague/.test(s)) return "colleagues";
  if (/delegate|attendee/.test(s)) return "attendees";
  if (/kid/.test(s)) return "kids";
  return "guests";
}

export function parseDate(t: string, base: string = today()): string | null {
  if (/\btoday\b|आज/.test(t)) return base;
  if (/day after tomorrow|परसों|परवा/.test(t)) return addDays(base, 2);
  if (/tomorrow|कल|उद्या/.test(t)) return addDays(base, 1);
  const inDays = t.match(/in (\d+) days?/);
  if (inDays) return addDays(base, parseInt(inDays[1], 10));
  const inWeeks = t.match(/in (\d+|a|two|three) weeks?/);
  if (inWeeks) {
    const n = inWeeks[1] === "a" ? 1 : inWeeks[1] === "two" ? 2 : inWeeks[1] === "three" ? 3 : parseInt(inWeeks[1], 10);
    return addDays(base, n * 7);
  }
  for (const [re, day] of WEEKDAY_WORDS) {
    if (re.test(t)) {
      const d = nextWeekday(day, base);
      // "next week saturday" / "saturday after next" pushes one more week
      return /after next|next week/.test(t) ? addDays(d, 7) : d;
    }
  }
  if (/next week|अगले हफ्ते|पुढच्या आठवड्यात/.test(t)) return addDays(base, 7);
  if (/next month|अगले महीने|पुढच्या महिन्यात/.test(t)) return addDays(base, 30);

  const iso = t.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const dmy = t.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/);
  if (dmy) {
    const y = dmy[3].length === 2 ? 2000 + parseInt(dmy[3], 10) : parseInt(dmy[3], 10);
    return toISODate(new Date(y, parseInt(dmy[2], 10) - 1, parseInt(dmy[1], 10)));
  }
  const monthRe = MONTHS.join("|");
  const dm = t.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${monthRe})[a-z]*\\b(?:\\s+(\\d{4}))?`)) ?? null;
  const md = t.match(new RegExp(`\\b(${monthRe})[a-z]*\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(\\d{4}))?`));
  const pick = dm ? { d: dm[1], m: dm[2], y: dm[3] } : md ? { d: md[2], m: md[1], y: md[3] } : null;
  if (pick) {
    const b = new Date(`${base}T00:00:00`);
    const month = MONTHS.indexOf(pick.m.slice(0, 3));
    let year = pick.y ? parseInt(pick.y, 10) : b.getFullYear();
    let d = new Date(year, month, parseInt(pick.d, 10));
    if (!pick.y && toISODate(d) < base) { year += 1; d = new Date(year, month, parseInt(pick.d, 10)); }
    return toISODate(d);
  }
  return null;
}

export function parseTime(t: string): string | null {
  const m = t.match(/(?:at|from|starting|start at|starts at|by)?\s*\b(\d{1,2})(?::(\d{2}))?\s*(am|pm|बजे)\b/);
  if (m) {
    let h = parseInt(m[1], 10);
    const min = m[2] ? parseInt(m[2], 10) : 0;
    if (m[3] === "pm" && h < 12) h += 12;
    if (m[3] === "am" && h === 12) h = 0;
    if (m[3] === "बजे" && h < 10) h += 12;
    if (h >= 0 && h < 24) return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
  }
  if (/morning|सुबह|सकाळी/.test(t)) return "10:00";
  if (/lunch|afternoon|दोपहर|दुपारी/.test(t)) return "12:30";
  if (/evening|शाम|संध्याकाळी/.test(t)) return "18:00";
  if (/night|रात|रात्री/.test(t)) return "19:00";
  return null;
}

export function parseDuration(t: string): number | null {
  const m = t.match(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|घंटे|तास)/);
  if (m) {
    const n = parseFloat(m[1]);
    if (n >= 1 && n <= 16) return n;
  }
  if (/full day|पूरे दिन|पूर्ण दिवस/.test(t)) return 8;
  if (/half day/.test(t)) return 4;
  return null;
}

export function parseDiet(t: string): Diet | null {
  if (/veg (?:and|&|\+|or) non[- ]?veg|mixed menu|both veg/.test(t)) return "mixed";
  if (/non[- ]?veg|nonveg|chicken|mutton|fish|मांसाहारी|नॉनवेज/.test(t)) return "non_veg";
  if (/\bjain\b|जैन/.test(t)) return "jain";
  if (/vegan|वीगन/.test(t)) return "vegan";
  if (/\bveg\b|vegetarian|pure veg|शाकाहारी|वेज|शाकाहार/.test(t)) return "veg";
  return null;
}

export function parseServices(t: string): Category[] {
  const found = new Set<Category>();
  for (const [re, cat] of SERVICE_KEYWORDS) if (re.test(t)) found.add(cat);
  return CATEGORIES.filter((c) => found.has(c));
}

export function parseCity(t: string): string | null {
  for (const [re, city] of CITY_ALIASES) if (re.test(t)) return city;
  return null;
}

export function parseEventType(t: string): EventType | null {
  for (const [re, type] of EVENT_KEYWORDS) if (re.test(t)) return type;
  return null;
}

export function parseTheme(t: string): string | null {
  const m = t.match(/theme(?:d)?\s*(?:is|:|of|as|to)?\s*["']?([a-z][a-z ]{2,30}?)["']?(?:[,.;]|\s+(?:with|and|for|in|at)\b|$)/) ?? t.match(/\b([a-z]+(?: [a-z]+)?) theme\b/);
  if (!m) return null;
  const theme = m[1].trim();
  return /^(a|the|any|some|nice|good)$/.test(theme) ? null : theme;
}

export interface ParsedRequest {
  requirements: EventRequirements;
  assumptions: string[];
  detected: string[];
}

export function parseEventRequest(prompt: string, defaults: { city?: string; today?: string; diet?: Diet } = {}): ParsedRequest {
  const t = normalise(prompt);
  const base = defaults.today ?? today();
  const assumptions: string[] = [];
  const detected: string[] = [];

  const eventType = parseEventType(t) ?? "other";
  if (eventType === "other") assumptions.push("Event type not stated, planned as a general celebration.");
  else detected.push(`Event type: ${EVENT_TYPE_LABELS[eventType]}`);

  const guests = parseGuests(t);
  const guestCount = guests?.count ?? 100;
  if (!guests) assumptions.push("Guest count not stated, assumed 100.");
  else detected.push(`Guests: ${guestCount}`);

  let budget = parseBudget(t);
  if (!budget) {
    budget = guestCount * 450;
    assumptions.push(`Budget not stated, assumed ${formatINR(budget)} (₹450 per guest).`);
  } else detected.push(`Budget: ${formatINR(budget)}`);

  const city = parseCity(t) ?? defaults.city ?? "Pune";
  if (!parseCity(t)) assumptions.push(`City not stated, using ${city}.`);
  else detected.push(`City: ${city}`);

  let date = parseDate(t, base);
  if (!date) {
    date = nextWeekday("saturday", addDays(base, 6));
    assumptions.push(`Date not stated, planned for ${date}, about two weeks out.`);
  } else detected.push(`Date: ${date}`);

  const startTime = parseTime(t) ?? "18:00";
  const durationHours = parseDuration(t) ?? 4;
  const dietary = parseDiet(t) ?? defaults.diet ?? "veg";
  if (!parseDiet(t)) assumptions.push(`Menu preference not stated, planned ${dietary === "veg" ? "vegetarian" : dietary.replace("_", " ")} from your defaults.`);
  let services = parseServices(t);
  if (services.length === 0) {
    services = ["venue", "catering", "decoration", "lighting", "sound"];
    assumptions.push("Services not listed, included venue, catering, decoration, lighting and sound.");
  }
  // Decoration is implied by a theme; catering by a menu preference.
  const theme = parseTheme(t);
  if (theme && !services.includes("decoration")) services.push("decoration");
  if (parseDiet(t) && !services.includes("catering")) services.push("catering");

  const noun = guests?.noun ?? "guests";
  const title = `${EVENT_TYPE_LABELS[eventType]} for ${guestCount} ${noun}`;

  return {
    requirements: {
      title, eventType, city, area: null, date, startTime, durationHours, guestCount, budget, dietary,
      services: CATEGORIES.filter((c) => services.includes(c)), theme, notes: null, language: detectLanguage(prompt),
    },
    assumptions,
    detected,
  };
}

/** Parse a conversational change against current requirements. Returns null when nothing changeable was found. */
export function parseChange(instruction: string, current: EventRequirements, base: string = today()): { change: RequirementChange; described: string[] } | null {
  const t = normalise(instruction);
  const change: RequirementChange = {};
  const described: string[] = [];

  // Guests: relative first, then absolute
  const rel = t.match(/(add|plus|increase(?: guests)? by|\+|more|reduce(?: guests)? by|minus|remove|fewer|less)\s*(\d[\d,]*)\s*(?:more\s*)?(?:students?|guests?|people|persons?|pax|attendees?)?/);
  const relGuest = rel && /students?|guests?|people|persons?|pax|attendees?|more/.test(t.slice(rel.index ?? 0, (rel.index ?? 0) + rel[0].length + 12)) && !/budget|₹|rs|k\b|lakh/.test(rel[0]);
  if (rel && relGuest) {
    const n = parseInt(rel[2].replace(/,/g, ""), 10);
    const sign = /reduce|minus|remove|fewer|less/.test(rel[1]) ? -1 : 1;
    change.guestCount = Math.max(5, current.guestCount + sign * n);
  } else {
    const g = parseGuests(t);
    if (g && g.count !== current.guestCount && !/budget/.test(t.slice(Math.max(0, t.indexOf(String(g.count)) - 10), t.indexOf(String(g.count))))) change.guestCount = g.count;
  }
  if (change.guestCount) described.push(`Guests ${current.guestCount} → ${change.guestCount}`);

  // Budget: relative or absolute
  const relBudget = t.match(/(?:increase|raise|add|reduce|cut|lower|decrease)\s*(?:the\s*)?budget\s*by\s*(?:₹|rs\.?)?\s*([\d,.]+)\s*(k|lakhs?|l|thousand)?/) ?? t.match(/(add|cut)\s*(?:₹|rs\.?)?\s*([\d,.]+)\s*(k|lakhs?|l|thousand)?\s*(?:to|from)\s*(?:the\s*)?budget/);
  if (relBudget) {
    const isVerbFirst = relBudget.length === 4 && /add|cut/.test(relBudget[1] ?? "");
    const value = isVerbFirst ? amount(relBudget[2], relBudget[3]) : amount(relBudget[1], relBudget[2]);
    const down = /reduce|cut|lower|decrease/.test(relBudget[0]);
    change.budget = Math.max(1000, current.budget + (down ? -value : value));
  } else if (/budget|₹|rs\.?|lakh|\d+\s*k\b/.test(t)) {
    const b = parseBudget(t);
    if (b && b !== current.budget) change.budget = b;
  }
  if (change.budget) described.push(`Budget ${formatINR(current.budget)} → ${formatINR(change.budget)}`);

  const date = /date|move|shift|postpone|prepone|reschedule|on |next|tomorrow|saturday|sunday|monday|tuesday|wednesday|thursday|friday/.test(t) ? parseDate(t, base) : null;
  if (date && date !== current.date) { change.date = date; described.push(`Date ${current.date} → ${date}`); }

  const time = parseTime(t);
  if (time && time !== current.startTime && /start|begin|from|at \d|pm|am/.test(t)) { change.startTime = time; described.push(`Start ${current.startTime} → ${time}`); }
  const dur = parseDuration(t);
  if (dur && dur !== current.durationHours) { change.durationHours = dur; described.push(`Duration ${current.durationHours} h → ${dur} h`); }

  const diet = parseDiet(t);
  if (diet && diet !== current.dietary && /food|menu|veg|jain|vegan|catering|chicken|mutton|meal|शाकाहारी|मांसाहारी/.test(t)) { change.dietary = diet; described.push(`Menu ${current.dietary} → ${diet}`); }

  const city = parseCity(t);
  if (city && city !== current.city) { change.city = city; described.push(`City ${current.city} → ${city}`); }

  const theme = parseTheme(t);
  if (theme && theme !== current.theme) { change.theme = theme; described.push(`Theme → ${theme}`); }

  // Services added or removed
  const removeRe = /(?:remove|drop|without|no|skip|cancel|don't need|do not need|exclude)\s+(?:the\s+|a\s+|any\s+)?([a-z ]+?)(?:[,.;]|\s+and\s+|$)/g;
  const removed = new Set<Category>();
  for (const m of t.matchAll(removeRe)) for (const c of parseServices(m[1])) removed.add(c);
  const addRe = /(?:add|include|need|want|also|plus|with|book)\s+(?:a\s+|an\s+|the\s+|some\s+)?([a-z ]+?)(?:[,.;]|\s+and\s+|$)/g;
  const added = new Set<Category>();
  for (const m of t.matchAll(addRe)) for (const c of parseServices(m[1])) if (!removed.has(c)) added.add(c);
  const addServices = [...added].filter((c) => !current.services.includes(c));
  const removeServices = [...removed].filter((c) => current.services.includes(c));
  if (addServices.length) { change.addServices = addServices; described.push(`Added ${addServices.join(", ")}`); }
  if (removeServices.length) { change.removeServices = removeServices; described.push(`Removed ${removeServices.join(", ")}`); }

  return described.length ? { change, described } : null;
}

export function applyChange(current: EventRequirements, change: RequirementChange): EventRequirements {
  const { addServices, removeServices, ...rest } = change;
  const next: EventRequirements = { ...current, ...Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined && v !== null)) } as EventRequirements;
  let services = [...(rest.services ?? current.services)];
  for (const c of addServices ?? []) if (!services.includes(c)) services.push(c);
  services = services.filter((c) => !(removeServices ?? []).includes(c));
  if (services.length === 0) services = ["venue"];
  next.services = CATEGORIES.filter((c) => services.includes(c));
  if (change.guestCount && current.title.match(/\d+/)) next.title = current.title.replace(/\d+/, String(change.guestCount));
  return next;
}
