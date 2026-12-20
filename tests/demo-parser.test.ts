import { describe, expect, it } from "vitest";
import { applyChange, parseBudget, parseChange, parseDate, parseEventRequest } from "@/lib/ai/demo-parser";

const BASE = "2026-12-20"; // a Sunday

describe("demonstration parser", () => {
  it("understands the flagship English request", () => {
    const { requirements: r, assumptions } = parseEventRequest("Organize a farewell party for 200 students in Pune within ₹50,000 next Saturday, including vegetarian catering, decoration, a venue, lighting and a sound system.", { today: BASE });
    expect(r).toMatchObject({ eventType: "farewell", guestCount: 200, budget: 50000, city: "Pune", date: "2026-12-26", dietary: "veg" });
    expect(r.services).toEqual(["venue", "catering", "decoration", "lighting", "sound"]);
    expect(r.title).toBe("Farewell party for 200 students");
    expect(assumptions).toEqual([]);
  });

  it("understands Hindi and Marathi requests", () => {
    const hi = parseEventRequest("अगले शनिवार पुणे में 120 लोगों के लिए जन्मदिन पार्टी, बजट 60 हजार, शाकाहारी खाना, सजावट, हॉल और फोटो चाहिए", { today: BASE }).requirements;
    expect(hi).toMatchObject({ eventType: "birthday", guestCount: 120, budget: 60000, city: "Pune", date: "2026-12-26", dietary: "veg", language: "hi" });
    expect(hi.services).toEqual(expect.arrayContaining(["venue", "catering", "decoration", "photography"]));
    const mr = parseEventRequest("पुढच्या रविवारी पुण्यात 80 पाहुण्यांसाठी साखरपुडा, बजेट 1.2 लाख, जैन जेवण, सजावट, हॉल आणि लाइट", { today: BASE }).requirements;
    expect(mr).toMatchObject({ eventType: "engagement", guestCount: 80, budget: 120000, dietary: "jain", language: "mr", date: "2026-12-27" });
  });

  it("parses budget formats", () => {
    expect(parseBudget("budget 50k")).toBe(50000);
    expect(parseBudget("within 1.5 lakh")).toBe(150000);
    expect(parseBudget("₹ 75,000 total")).toBe(75000);
    expect(parseBudget("rs. 2,50,000")).toBe(250000);
    expect(parseBudget("for 200 people")).toBeNull();
  });

  it("resolves relative and absolute dates", () => {
    expect(parseDate("next saturday", BASE)).toBe("2026-12-26");
    expect(parseDate("tomorrow", BASE)).toBe("2026-12-21");
    expect(parseDate("on 15 march", BASE)).toBe("2027-03-15");
    expect(parseDate("in 2 weeks", BASE)).toBe("2027-01-03");
    expect(parseDate("12/02/2027", BASE)).toBe("2027-02-12");
  });

  it("records assumptions for missing details", () => {
    const { requirements, assumptions } = parseEventRequest("Plan something fun", { today: BASE, city: "Mumbai" });
    expect(requirements.city).toBe("Mumbai");
    expect(requirements.guestCount).toBe(100);
    expect(assumptions.length).toBeGreaterThanOrEqual(4);
  });

  it("parses conversational changes against current requirements", () => {
    const { requirements: cur } = parseEventRequest("Farewell for 200 students in Pune within 50000 next saturday with veg catering, decoration, venue, lighting and sound", { today: BASE });
    expect(parseChange("add 50 more guests", cur, BASE)?.change.guestCount).toBe(250);
    expect(parseChange("make it 180 students", cur, BASE)?.change.guestCount).toBe(180);
    expect(parseChange("increase budget by 10k", cur, BASE)?.change.budget).toBe(60000);
    expect(parseChange("make the food jain", cur, BASE)?.change.dietary).toBe("jain");
    expect(parseChange("move it to next sunday", cur, BASE)?.change.date).toBe("2026-12-27");
    const svc = parseChange("add a photographer and remove decoration", cur, BASE)!;
    const next = applyChange(cur, svc.change);
    expect(next.services).toContain("photography");
    expect(next.services).not.toContain("decoration");
    expect(parseChange("thanks, looks great", cur, BASE)).toBeNull();
  });
});
