"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CheckCircle, DownloadSimple, FilePdf, Handshake, Sparkle, UploadSimple, WarningOctagon, Warning, XCircle } from "@phosphor-icons/react/dist/ssr";
import { formatINR, unitLabel } from "@/lib/format";
import type { NegotiationOpportunity } from "@/lib/types";
import { CATEGORY_LABELS } from "@/lib/types";
import type { QuoteAnalysis } from "@/lib/quotation";
import { Badge, Button, Card, CardHeader, cn, EmptyState, Field, Input, Textarea } from "../ui";
import { api, Modal } from "../ui/client";
import { useToast } from "../ui/Toast";

export interface QuoteRow {
  id: number; vendor_name: string; category: string; amount: number; status: string; source: string; file_name: string | null;
  counter_amount: number | null; counter_message: string | null; vendor_reply: string | null; final_amount: number | null; analysis: QuoteAnalysis | null; hasVendorAccount: boolean;
}

const STATUS: Record<string, { label: string; tone: "neutral" | "plum" | "good" | "bad" | "warn" | "marigold" }> = {
  received: { label: "Received", tone: "neutral" }, countered: { label: "Waiting for vendor", tone: "plum" }, vendor_countered: { label: "Vendor countered", tone: "marigold" },
  accepted: { label: "Accepted", tone: "good" }, rejected: { label: "Rejected", tone: "bad" },
};

function Analysis({ a }: { a: QuoteAnalysis }) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Badge tone={a.source === "claude" ? "plum" : "neutral"}>{a.source === "claude" ? "Read by Claude" : "Read by built in parser"}</Badge>
        <Badge tone="good">Recommended counter {formatINR(a.recommendedCounter)}</Badge>
        {a.potentialSaving > 0 && <Badge tone="marigold">Potential saving {formatINR(a.potentialSaving)}</Badge>}
      </div>
      <ul className="space-y-2">
        {a.findings.map((f, i) => (
          <li key={i} className={cn("rounded-xl px-3 py-2", f.severity === "high" ? "bg-bad-bg" : f.severity === "medium" ? "bg-warn-bg" : "bg-ivory-200")}>
            <p className={cn("flex items-center gap-2 title-4", f.severity === "high" ? "text-bad" : f.severity === "medium" ? "text-warn" : "text-plum-900")}>{f.severity === "high" ? <WarningOctagon size={16} weight="fill" /> : <Warning size={16} weight="fill" />}{f.title}{f.impact ? <span className="tabular">({f.impact > 0 ? "+" : "−"}{formatINR(Math.abs(f.impact))})</span> : null}</p>
            <p className="caption-2 text-plum-900">{f.detail}</p>
          </li>
        ))}
      </ul>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-left caption-2">
          <thead><tr className="caption-3 text-muted"><th className="py-1">Line</th><th className="py-1 text-right">Qty × rate</th><th className="py-1 text-right">Quoted</th><th className="py-1 text-right">Market median</th><th className="py-1 text-right">Fair</th></tr></thead>
          <tbody className="divide-y divide-line tabular">
            {a.lineAssessments.map((l, i) => (
              <tr key={i}><td className="py-1">{l.description}</td><td className="py-1 text-right">{l.quantity} × {formatINR(l.rate)}</td><td className="py-1 text-right">{formatINR(l.amount)}</td><td className="py-1 text-right">{l.marketMedian ? formatINR(l.marketMedian) : "n/a"}</td><td className={cn("py-1 text-right", l.fairAmount < l.amount ? "text-good" : "")}>{formatINR(l.fairAmount)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function QuotationDesk({ eventId, quotes, opportunities }: { eventId: number; quotes: QuoteRow[]; opportunities: NegotiationOpportunity[] }) {
  const router = useRouter();
  const { show } = useToast();
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [latest, setLatest] = useState<QuoteAnalysis | null>(null);
  const [counter, setCounter] = useState<{ q: QuoteRow; amount: string; message: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true); setUploadError(null); setLatest(null);
    const fd = new FormData();
    fd.append("file", file);
    try {
      const res = await fetch(`/api/events/${eventId}/quotations`, { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Upload failed");
      setLatest(data.analysis);
      show(`Analysed ${file.name}: ${data.analysis.findings.length} findings`);
      router.refresh();
    } catch (err) { setUploadError(err instanceof Error ? err.message : "Upload failed"); }
    finally { setUploading(false); }
  };

  const act = async (q: QuoteRow, body: Record<string, unknown>, label: string) => {
    setBusy(`${q.id}:${body.action}`);
    try {
      const res = await api<{ status: string; amount?: number; reply?: string; waitingForVendor?: boolean }>(`/api/quotations/${q.id}`, { method: "POST", json: body });
      show(res.waitingForVendor ? `Counteroffer sent to ${q.vendor_name}. They respond from their dashboard.` : res.reply ? `${q.vendor_name}: ${res.reply}` : label);
      setCounter(null);
      router.refresh();
    } catch (err) { show(err instanceof Error ? err.message : "Action failed", "error"); }
    finally { setBusy(null); }
  };

  const startFromOpportunity = async (o: NegotiationOpportunity) => {
    setBusy(`opp:${o.listingId}`);
    try {
      const res = await api<{ id: number }>(`/api/events/${eventId}/quotations`, { method: "POST", json: { listingId: o.listingId } });
      router.refresh();
      setCounter({ q: { id: res.id, vendor_name: o.vendorName, category: o.category, amount: o.currentPrice * o.quantity, status: "received", source: "marketplace", file_name: null, counter_amount: null, counter_message: null, vendor_reply: null, final_amount: null, analysis: null, hasVendorAccount: false }, amount: String(o.targetPrice * o.quantity), message: o.draft });
    } catch (err) { show(err instanceof Error ? err.message : "Could not start negotiation", "error"); }
    finally { setBusy(null); }
  };

  const polish = async () => {
    if (!counter) return;
    setBusy("polish");
    try {
      const res = await api<{ text: string; source: string }>(`/api/quotations/${counter.q.id}`, { method: "POST", json: { action: "polish", draft: counter.message } });
      setCounter({ ...counter, message: res.text });
      show(res.source === "claude" ? "Draft polished by Claude" : "Demonstration mode keeps the data backed template");
    } catch (err) { show(err instanceof Error ? err.message : "Polish failed", "error"); }
    finally { setBusy(null); }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <CardHeader title="Analyse a quotation PDF" subtitle="Arithmetic, totals, hidden charges and market benchmarks are checked in code on every upload" flush className="mb-4" />
          <label className={cn("flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-ivory-400 bg-white px-6 py-8 text-center transition-colors duration-300 ease-expo hover:border-plum-300 hover:bg-plum-50", uploading && "pointer-events-none opacity-60")}>
            <UploadSimple size={28} className="text-plum-500" />
            <span className="title-4 text-plum-950">{uploading ? "Reading and checking the quote" : "Choose a PDF quotation"}</span>
            <span className="caption-5 text-muted">Text based PDF up to 8 MB</span>
            <input type="file" accept="application/pdf" className="sr-only" onChange={(e) => upload(e.target.files?.[0])} disabled={uploading} />
          </label>
          {uploadError && <p className="caption-1 mt-3 text-bad" role="alert">{uploadError}</p>}
          <a href={`/api/quotations/sample?eventId=${eventId}`} className="mt-3 inline-flex items-center gap-1 caption-4 text-plum-700 underline"><DownloadSimple size={14} /> Download a sample quotation with deliberate errors</a>
          {latest && <div className="mt-4 border-t border-line pt-4"><Analysis a={latest} /></div>}
        </Card>
        <Card className="p-6">
          <CardHeader title="Negotiation Agent opportunities" subtitle="Targets come from the median of comparable listings in your city" flush className="mb-4" />
          {opportunities.length === 0 ? <p className="body-6 text-muted">Every planned vendor is at or below market. Nothing to negotiate.</p> : (
            <ul className="space-y-3">
              {opportunities.map((o) => (
                <li key={o.listingId} className="rounded-xl border border-line bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div><p className="title-4 text-plum-950">{o.vendorName}</p><p className="caption-5 text-muted">{CATEGORY_LABELS[o.category]} · {o.quantity} × {formatINR(o.currentPrice)} {unitLabel(o.unit)}</p></div>
                    <Badge tone="good">Save up to {formatINR(o.potentialSaving)}</Badge>
                  </div>
                  <p className="caption-2 mt-2 text-plum-900">{o.reason}. Target {formatINR(o.targetPrice)} {unitLabel(o.unit)}.</p>
                  <Button size="sm" variant="plum" className="mt-3" loading={busy === `opp:${o.listingId}`} onClick={() => startFromOpportunity(o)}><Handshake size={16} /> Review draft and send</Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="p-6">
        <CardHeader title="Quotations" subtitle="Counteroffers to vendors with an account wait for their reply; fictional demo vendors answer through the negotiation model" flush className="mb-4" />
        {quotes.length === 0 ? <EmptyState icon={<FilePdf size={22} />} title="No quotations yet" body="Upload a vendor PDF or start from a negotiation opportunity." /> : (
          <ul className="space-y-4">
            {quotes.map((q) => (
              <li key={q.id} className="rounded-2xl border border-line bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="title-3 text-plum-950">{q.vendor_name} <Badge tone={STATUS[q.status]?.tone ?? "neutral"}>{STATUS[q.status]?.label ?? q.status}</Badge></p>
                    <p className="caption-5 text-muted">{CATEGORY_LABELS[q.category as keyof typeof CATEGORY_LABELS] ?? q.category} · {q.source === "uploaded" ? `Uploaded ${q.file_name}` : "From marketplace plan"}</p>
                  </div>
                  <div className="text-right tabular">
                    <p className="body-4">{formatINR(q.amount)}</p>
                    {q.final_amount != null && <p className="caption-3 text-good">Final {formatINR(q.final_amount)} · saved {formatINR(q.amount - q.final_amount)}</p>}
                    {q.status === "vendor_countered" && q.counter_amount && <p className="caption-3 text-marigold-700">Vendor offers {formatINR(q.counter_amount)}</p>}
                    {q.status === "countered" && q.counter_amount && <p className="caption-3 text-plum-700">You offered {formatINR(q.counter_amount)}</p>}
                  </div>
                </div>
                {q.vendor_reply && <p className="caption-2 mt-2 rounded-lg bg-ivory-200 px-3 py-2 text-plum-900">Vendor: {q.vendor_reply}</p>}
                {q.analysis && <details className="mt-3"><summary className="cursor-pointer caption-4 text-plum-700">View analysis ({q.analysis.findings.length} findings)</summary><div className="mt-3"><Analysis a={q.analysis} /></div></details>}
                {!["accepted", "rejected"].includes(q.status) && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {q.status !== "countered" && <Button size="sm" variant="plum" onClick={() => setCounter({ q, amount: String(q.analysis?.recommendedCounter ?? q.counter_amount ?? Math.round(q.amount * 0.92)), message: q.counter_message ?? `Dear ${q.vendor_name} team,\n\nThank you for your quotation of ${formatINR(q.amount)}. Based on comparable listings we would like to confirm at ${formatINR(q.analysis?.recommendedCounter ?? Math.round(q.amount * 0.92))}.${q.analysis?.findings.length ? `\n\nWe also noticed: ${q.analysis.findings.slice(0, 3).map((f) => f.title.toLowerCase()).join("; ")}.` : ""}\n\nWarm regards` })}><Handshake size={16} /> Counteroffer</Button>}
                    <Button size="sm" variant="secondary" loading={busy === `${q.id}:accept`} onClick={() => act(q, { action: "accept" }, "Quotation accepted")}><CheckCircle size={16} /> Accept {q.status === "vendor_countered" && q.counter_amount ? formatINR(q.counter_amount) : formatINR(q.amount)}</Button>
                    <Button size="sm" variant="ghost" loading={busy === `${q.id}:reject`} onClick={() => act(q, { action: "reject" }, "Quotation rejected")}><XCircle size={16} /> Reject</Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Modal open={!!counter} onClose={() => setCounter(null)} title={counter ? `Counteroffer to ${counter.q.vendor_name}` : ""} wide>
        {counter && (
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); const amount = Math.round(Number(counter.amount)); if (!amount || amount >= counter.q.amount) { show("Offer must be lower than the quoted amount", "error"); return; } act(counter.q, { action: "counter", amount, message: counter.message }, "Counteroffer sent"); }}>
            <p className="caption-2 text-muted">Quoted {formatINR(counter.q.amount)}. Saving at your offer: {formatINR(Math.max(0, counter.q.amount - Number(counter.amount || 0)))}.</p>
            <Field label="Your offer (₹ total)" htmlFor="offer"><Input id="offer" inputMode="numeric" value={counter.amount} onChange={(e) => setCounter({ ...counter, amount: e.target.value.replace(/[^\d]/g, "") })} /></Field>
            <Field label="Message" htmlFor="msg"><Textarea id="msg" rows={10} value={counter.message} onChange={(e) => setCounter({ ...counter, message: e.target.value })} /></Field>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="secondary" loading={busy === "polish"} onClick={polish}><Sparkle size={16} weight="fill" /> Polish with AI</Button>
              <Button type="submit" loading={!!busy && busy.endsWith(":counter")}><Handshake size={16} /> Send counteroffer</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
