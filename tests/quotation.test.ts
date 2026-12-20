import { describe, expect, it } from "vitest";
import { analyseQuote, extractPdfText, parseQuotationText, samplePdf } from "@/lib/quotation";

describe("quotation PDF analysis", () => {
  it("reads the sample PDF and flags every planted problem", async () => {
    const text = await extractPdfText(await samplePdf("Test farewell", "2027-01-09"));
    const parsed = parseQuotationText(text);
    expect(parsed.vendorName).toBe("Royal Feast Caterers");
    expect(parsed.lines).toHaveLength(5);
    expect(parsed.statedTotal).toBe(92036);
    const a = analyseQuote(parsed, "Pune", "parser");
    const titles = a.findings.map((f) => f.title);
    expect(titles.some((t) => t.includes("Arithmetic error") && t.includes("mocktail"))).toBe(true);
    expect(titles.some((t) => t.includes("Total does not match"))).toBe(true);
    expect(titles.some((t) => t.includes("above market"))).toBe(true);
    expect(titles.filter((t) => t.startsWith("Additional charge"))).toHaveLength(2);
    expect(a.recommendedCounter).toBeLessThan(parsed.statedTotal!);
    expect(a.potentialSaving).toBe(parsed.statedTotal! - a.recommendedCounter);
  });

  it("accepts a clean quote without false alarms on arithmetic", () => {
    const a = analyseQuote(parseQuotationText("From: Good Caterers\nVeg buffet 100 plates 150 15000\nGrand Total 15000\nValid for 10 days\nCancellation: full refund 7 days before"), "Pune", "parser");
    expect(a.findings.filter((f) => f.severity === "high")).toHaveLength(0);
  });
});
