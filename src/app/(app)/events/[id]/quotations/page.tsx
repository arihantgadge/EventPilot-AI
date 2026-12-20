import { notFound } from "next/navigation";
import { QuotationDesk, type QuoteRow } from "@/components/events/QuotationDesk";
import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { getEventForUser, latestVersion } from "@/lib/repo/events";

export default async function QuotationsPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("organizer");
  const id = Number((await params).id);
  try { getEventForUser(id, user); } catch { notFound(); }
  const rows = all<Omit<QuoteRow, "analysis" | "hasVendorAccount"> & { analysis: string | null; vendor_user_id: number | null }>(
    "SELECT q.*, v.user_id AS vendor_user_id FROM quotations q LEFT JOIN vendors v ON v.id = q.vendor_id WHERE q.event_id = ? ORDER BY q.id DESC", id);
  const quotes: QuoteRow[] = rows.map((r) => ({ ...r, analysis: r.analysis ? JSON.parse(r.analysis) : null, hasVendorAccount: !!r.vendor_user_id }));
  return <QuotationDesk eventId={id} quotes={quotes} opportunities={latestVersion(id)?.plan.negotiation ?? []} />;
}
