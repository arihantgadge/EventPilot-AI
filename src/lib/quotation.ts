import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { analyzeDocumentJSON, isAIEnabled } from "./ai/client";
import { formatINR } from "./format";
import { marketStats } from "./repo/catalog";
import type { Category } from "./types";

export interface QuoteLine { description: string; quantity: number; unit: string; rate: number; amount: number }
export interface ParsedQuote { vendorName: string; category: Category; lines: QuoteLine[]; statedTotal: number | null; taxes: number; validity: string | null; terms: string[] }

export interface QuoteFinding { severity: "high" | "medium" | "low"; title: string; detail: string; impact: number }
export interface QuoteAnalysis {
  parsed: ParsedQuote;
  computedTotal: number;
  fairTotal: number;
  findings: QuoteFinding[];
  recommendedCounter: number;
  potentialSaving: number;
  lineAssessments: (QuoteLine & { category: Category | null; marketMedian: number | null; verdict: "fair" | "high" | "low" | "unknown"; fairAmount: number })[];
  source: "claude" | "parser";
}

const LINE_HINTS: [RegExp, Category, string][] = [
  [/plate|thali|buffet|meal|catering|menu|dinner|lunch/i, "catering", "plate"],
  [/speaker/i, "sound", "pair"],
  [/mic(rophone)?/i, "sound", "unit"],
  [/mixer/i, "sound", "unit"],
  [/par|light|fairy|uplight|moving head/i, "lighting", "set"],
  [/projector|screen|led wall/i, "av", "day"],
  [/chair/i, "furniture", "unit"],
  [/table/i, "furniture", "unit"],
  [/decor|backdrop|stage|arch|floral|theme/i, "decoration", "event"],
  [/photo|video/i, "photography", "event"],
  [/hall|venue|lawn|banquet/i, "venue", "event"],
];

const HIDDEN = /service charge|handling|transport|logistics|convenience|setup fee|overtime|miscellaneous|misc\.|labour|labor/i;

export async function extractPdfText(data: Uint8Array): Promise<string> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(data)); // PDF.js takes ownership of the buffer it receives
  const { text } = await extractText(pdf, { mergePages: true });
  return Array.isArray(text) ? text.join("\n") : text;
}

const num = (s: string) => Number(s.replace(/[₹,\s]|rs\.?|inr/gi, ""));

/** Rule based reader for typical quotation layouts: "description  qty  rate  amount" per line. */
export function parseQuotationText(text: string): ParsedQuote {
  const lines = text.split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  const vendorLine = lines.find((l) => /^(from|vendor|supplier)\s*:/i.test(l)) ?? lines[0] ?? "Unknown vendor";
  const vendorName = vendorLine.replace(/^(from|vendor|supplier)\s*:\s*/i, "").replace(/quotation/i, "").trim() || "Unknown vendor";
  const items: QuoteLine[] = [];
  let statedTotal: number | null = null;
  let taxes = 0;
  const amountRe = /(?:₹|rs\.?\s?)?\d[\d,]*(?:\.\d+)?/gi;
  for (const l of lines) {
    if (/grand total|total payable|^total\b/i.test(l)) {
      const nums = l.match(amountRe);
      if (nums) statedTotal = num(nums[nums.length - 1]);
      continue;
    }
    if (/\b(gst|cgst|sgst|tax)\b/i.test(l) && !/inclusive/i.test(l)) {
      const nums = l.match(amountRe);
      if (nums) taxes += num(nums[nums.length - 1]);
      continue;
    }
    const m = l.match(/^(.*?[a-z].*?)\s+(\d[\d,]*)\s*(plates?|pairs?|units?|sets?|days?|nos?|pcs|events?)?\s+(?:x\s*)?(?:₹|rs\.?\s?)?(\d[\d,]*(?:\.\d+)?)\s+(?:₹|rs\.?\s?)?(\d[\d,]*(?:\.\d+)?)$/i);
    if (m) {
      items.push({ description: m[1].replace(/[:\-–]+$/, "").trim(), quantity: num(m[2]), unit: (m[3] ?? "unit").replace(/s$/, "").toLowerCase(), rate: num(m[4]), amount: num(m[5]) });
      continue;
    }
    const lump = l.match(/^(.*?(?:service charge|transport|handling|setup fee|convenience|miscellaneous|labour).*?)\s+(?:₹|rs\.?\s?)?(\d[\d,]*(?:\.\d+)?)$/i);
    if (lump) items.push({ description: lump[1].trim(), quantity: 1, unit: "lump sum", rate: num(lump[2]), amount: num(lump[2]) });
  }
  const validity = lines.find((l) => /valid/i.test(l)) ?? null;
  const terms = lines.filter((l) => /advance|cancellation|refund|payment|deposit/i.test(l)).slice(0, 5);
  const category = guessCategory(items.map((i) => i.description).join(" ") + " " + vendorName);
  return { vendorName, category, lines: items, statedTotal, taxes, validity, terms };
}

export function guessCategory(text: string): Category {
  for (const [re, cat] of LINE_HINTS) if (re.test(text)) return cat;
  return "decoration";
}

/** Deterministic checks: arithmetic, totals, hidden charges and market benchmarks. */
export function analyseQuote(parsed: ParsedQuote, city: string, source: QuoteAnalysis["source"]): QuoteAnalysis {
  const findings: QuoteFinding[] = [];
  const lineAssessments = parsed.lines.map((line) => {
    const hint = LINE_HINTS.find(([re]) => re.test(line.description));
    const isHidden = HIDDEN.test(line.description);
    let marketMedian: number | null = null;
    let verdict: "fair" | "high" | "low" | "unknown" = "unknown";
    let fairAmount = line.amount;
    if (Math.abs(line.quantity * line.rate - line.amount) > 1) {
      findings.push({ severity: "high", title: `Arithmetic error on "${line.description}"`, detail: `${line.quantity} × ${formatINR(line.rate)} = ${formatINR(line.quantity * line.rate)}, but the quote says ${formatINR(line.amount)}.`, impact: line.amount - line.quantity * line.rate });
      fairAmount = line.quantity * line.rate;
    }
    if (hint && !isHidden) {
      const stats = marketStats(hint[1], city, hint[2]);
      if (stats) {
        marketMedian = stats.median;
        if (line.rate > stats.median * 1.15) {
          verdict = "high";
          fairAmount = Math.round(stats.median * line.quantity);
          findings.push({ severity: "medium", title: `"${line.description}" is above market`, detail: `${formatINR(line.rate)} per ${line.unit} versus a ${city} median of ${formatINR(stats.median)} across ${stats.count} listings.`, impact: line.amount - fairAmount });
        } else verdict = line.rate < stats.median * 0.8 ? "low" : "fair";
      }
    }
    if (isHidden) {
      findings.push({ severity: "medium", title: `Additional charge: ${line.description}`, detail: `${formatINR(line.amount)} that marketplace listings already include. Ask for it to be waived or justified.`, impact: line.amount });
      fairAmount = 0;
    }
    return { ...line, category: hint?.[1] ?? null, marketMedian, verdict, fairAmount };
  });
  const computedTotal = parsed.lines.reduce((s, l) => s + l.quantity * l.rate, 0) + parsed.taxes;
  if (parsed.statedTotal != null && Math.abs(parsed.statedTotal - (parsed.lines.reduce((s, l) => s + l.amount, 0) + parsed.taxes)) > 1) {
    findings.push({ severity: "high", title: "Total does not match the line items", detail: `Line items and taxes add up to ${formatINR(parsed.lines.reduce((s, l) => s + l.amount, 0) + parsed.taxes)}, but the stated total is ${formatINR(parsed.statedTotal)}.`, impact: parsed.statedTotal - (parsed.lines.reduce((s, l) => s + l.amount, 0) + parsed.taxes) });
  }
  if (!parsed.validity) findings.push({ severity: "low", title: "No validity date", detail: "Ask the vendor how long this price is held.", impact: 0 });
  if (!parsed.terms.some((t) => /cancel|refund/i.test(t))) findings.push({ severity: "low", title: "No cancellation terms", detail: "Ask for refund terms in writing before paying an advance.", impact: 0 });
  const quoted = parsed.statedTotal ?? computedTotal;
  const fairTotal = lineAssessments.reduce((s, l) => s + l.fairAmount, 0) + parsed.taxes;
  const recommendedCounter = Math.round(Math.min(quoted, fairTotal) / 10) * 10;
  return { parsed, computedTotal, fairTotal, findings: findings.sort((a, b) => ["high", "medium", "low"].indexOf(a.severity) - ["high", "medium", "low"].indexOf(b.severity)), recommendedCounter, potentialSaving: Math.max(0, quoted - recommendedCounter), lineAssessments, source };
}

const QUOTE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["vendorName", "lines", "statedTotal", "taxes", "validity", "terms"],
  properties: {
    vendorName: { type: "string" },
    lines: { type: "array", items: { type: "object", additionalProperties: false, required: ["description", "quantity", "unit", "rate", "amount"], properties: { description: { type: "string" }, quantity: { type: "number" }, unit: { type: "string" }, rate: { type: "number" }, amount: { type: "number" } } } },
    statedTotal: { anyOf: [{ type: "number" }, { type: "null" }] },
    taxes: { type: "number" },
    validity: { anyOf: [{ type: "string" }, { type: "null" }] },
    terms: { type: "array", items: { type: "string" } },
  },
};

/** Claude reads the PDF when available; the parser is the fallback. All checks run in code either way. */
export async function analysePdf(data: Uint8Array, city: string): Promise<QuoteAnalysis> {
  if (isAIEnabled()) {
    try {
      const raw = await analyzeDocumentJSON({
        system: "You transcribe vendor quotations exactly. Copy numbers as printed, even if they look wrong; do not correct arithmetic. Each line item needs quantity, unit, rate and amount. Lump sum charges have quantity 1.",
        prompt: "Extract this quotation.",
        pdfBase64: Buffer.from(data).toString("base64"),
        schema: QUOTE_SCHEMA,
      }) as Omit<ParsedQuote, "category">;
      return analyseQuote({ ...raw, category: guessCategory(raw.lines.map((l) => l.description).join(" ") + raw.vendorName) }, city, "claude");
    } catch { /* fall back to the parser */ }
  }
  return analyseQuote(parseQuotationText(await extractPdfText(data)), city, "parser");
}

/** A realistic sample quotation with deliberate problems, so the analysis can be demonstrated end to end. */
export async function samplePdf(eventTitle: string, date: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const plum = rgb(0.165, 0.086, 0.22);
  let y = 790;
  const text = (s: string, x: number, size = 11, f = font) => page.drawText(s, { x, y, size, font: f, color: plum });
  text("From: Royal Feast Caterers", 50, 16, bold); y -= 20;
  text("Shop 4, FC Road, Shivajinagar, Pune 411004 | GSTIN 27ABCDE1234F1Z5", 50, 9); y -= 34;
  text("QUOTATION", 50, 14, bold); y -= 18;
  text(`Event: ${eventTitle}`, 50); y -= 16;
  text(`Event date: ${date}`, 50); y -= 16;
  text("Quote no: RFC/2026/118", 50); y -= 30;
  text("Description", 50, 11, bold); text("Qty", 300, 11, bold); text("Rate", 380, 11, bold); text("Amount", 470, 11, bold); y -= 18;
  const rows: [string, string, string, string][] = [
    ["Veg dinner buffet", "210 plates", "289", "60690"],
    ["Welcome mocktail", "210 plates", "45", "9850"],
    ["Live chaat counter", "1 units", "6500", "6500"],
    ["Service charge 10%", "", "", "7664"],
    ["Transport and handling", "", "", "2500"],
  ];
  for (const [d, q, r, a] of rows) {
    if (q) {
      text(d, 50); text(q, 300); text(r, 380); text(a, 470);
    } else {
      text(d, 50); text(a, 470);
    }
    y -= 18;
  }
  y -= 10;
  text("GST 5% 3832", 50); y -= 18;
  text("Grand Total 92036", 50, 12, bold); y -= 30;
  text("Valid for 7 days from the date of issue.", 50, 10); y -= 14;
  text("50% advance to confirm. Balance payable on the event day.", 50, 10); y -= 14;
  text("Prices subject to change without notice.", 50, 10);
  return doc.save();
}
