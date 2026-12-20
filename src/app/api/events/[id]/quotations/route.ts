import { ApiError, intParam, ok, withUser } from "@/lib/api";
import { get, run } from "@/lib/db";
import { latestVersion } from "@/lib/repo/events";
import { analysePdf } from "@/lib/quotation";
import { getEventForUser } from "@/lib/repo/events";

export const maxDuration = 120;

/** Upload a vendor quotation PDF: extracted (Claude or parser), then checked against market data in code. */
export const POST = withUser<{ params: Promise<{ id: string }> }>(async (req, { params, user }) => {
  const id = intParam((await params).id);
  const ev = getEventForUser(id, user);
  if (req.headers.get("content-type")?.includes("application/json")) {
    // Start a negotiation from one of the Negotiation Agent's opportunities.
    const body = (await req.json().catch(() => ({}))) as { listingId?: number };
    const opp = latestVersion(id)?.plan.negotiation.find((n) => n.listingId === body.listingId);
    if (!opp) throw new ApiError(404, "That negotiation opportunity is no longer in the current plan.");
    const existing = get<{ id: number }>("SELECT id FROM quotations WHERE event_id = ? AND listing_id = ? AND status != 'rejected'", id, opp.listingId);
    if (existing) return ok({ id: existing.id });
    const qid = run(
      `INSERT INTO quotations (event_id, vendor_id, listing_id, vendor_name, category, amount, line_items, status, source, counter_amount, counter_message)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'received', 'marketplace', ?, ?)`,
      id, opp.vendorId, opp.listingId, opp.vendorName, opp.category, opp.currentPrice * opp.quantity,
      JSON.stringify([{ description: opp.vendorName, quantity: opp.quantity, unit: opp.unit, rate: opp.currentPrice, amount: opp.currentPrice * opp.quantity }]),
      opp.targetPrice * opp.quantity, opp.draft,
    ).lastId;
    return ok({ id: qid }, { status: 201 });
  }
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) throw new ApiError(400, "Choose a PDF quotation to upload.");
  if (file.size > 8 * 1024 * 1024) throw new ApiError(413, "Upload failed. The file is over 8 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (String.fromCharCode(...bytes.slice(0, 4)) !== "%PDF") throw new ApiError(415, "That file is not a PDF. Export the quotation as PDF and try again.");
  const analysis = await analysePdf(bytes, ev.city);
  if (analysis.parsed.lines.length === 0) throw new ApiError(422, "No line items could be read from this PDF. Check that it contains text rather than a scanned image.");
  const amount = analysis.parsed.statedTotal ?? analysis.computedTotal;
  const qid = run(
    `INSERT INTO quotations (event_id, vendor_name, category, amount, line_items, status, source, file_name, analysis, counter_amount)
     VALUES (?, ?, ?, ?, ?, 'received', 'uploaded', ?, ?, ?)`,
    id, analysis.parsed.vendorName, analysis.parsed.category, Math.round(amount), JSON.stringify(analysis.parsed.lines), file.name.slice(0, 120), JSON.stringify(analysis), analysis.recommendedCounter,
  ).lastId;
  return ok({ id: qid, analysis }, { status: 201 });
}, { role: "organizer" });
