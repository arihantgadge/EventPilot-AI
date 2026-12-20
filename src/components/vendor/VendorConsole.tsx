"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CalendarX, CheckCircle, Handshake, PencilSimple, Plus, Trash, XCircle } from "@phosphor-icons/react/dist/ssr";
import { formatDate, formatINR, unitLabel } from "@/lib/format";
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input, Select, Textarea } from "../ui";
import { api, Modal } from "../ui/client";
import { useToast } from "../ui/Toast";

export interface VBooking { event_id: number; event_title: string; date: string; items: string; total: number; status: string; organizer: string }
export interface VListing { id: number; title: string; description: string; price: number; unit: string; stock: number | null; active: number; kind: string; min_qty: number }
export interface VQuote { id: number; event_title: string; amount: number; counter_amount: number | null; counter_message: string | null; status: string }
export interface VBlackout { id: number; date: string; reason: string }

export function VendorConsole({ bookings, listings, quotes, blackouts }: { bookings: VBooking[]; listings: VListing[]; quotes: VQuote[]; blackouts: VBlackout[] }) {
  const router = useRouter();
  const { show } = useToast();
  const [cancel, setCancel] = useState<VBooking | null>(null);
  const [reason, setReason] = useState("");
  const [edit, setEdit] = useState<VListing | null>(null);
  const [adding, setAdding] = useState(false);
  const [nl, setNl] = useState({ title: "", description: "", price: "", unit: "plate", kind: "package", minQty: "1", stock: "" });
  const [bo, setBo] = useState({ date: "", reason: "Unavailable" });
  const [counter, setCounter] = useState<{ q: VQuote; amount: string; message: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const call = async (key: string, url: string, body: unknown, done: string) => {
    setBusy(key);
    try { const r = await api<Record<string, unknown>>(url, { method: url.includes("/listings/") ? "PATCH" : "POST", json: body }); show(done + (r.organizersAlerted ? ` · ${r.organizersAlerted} organizer(s) alerted` : "")); router.refresh(); return true; }
    catch (err) { show(err instanceof Error ? err.message : "Action failed", "error"); return false; }
    finally { setBusy(null); }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Upcoming bookings" subtitle="Confirmed and paid by organizers" />
        {bookings.length === 0 ? <div className="p-6"><EmptyState title="No upcoming bookings" body="Organizers book you from AI generated packages and the marketplace." /></div> : (
          <div className="overflow-x-auto px-6 pb-6 pt-3">
            <table className="w-full min-w-[640px] text-left">
              <thead><tr className="caption-3 uppercase tracking-wide text-muted"><th className="py-2 pr-3">Date</th><th className="py-2 pr-3">Event</th><th className="py-2 pr-3">Items</th><th className="py-2 pr-3 text-right">Amount</th><th className="py-2 pr-3">Status</th><th className="py-2" /></tr></thead>
              <tbody className="divide-y divide-line">
                {bookings.map((b) => (
                  <tr key={`${b.event_id}-${b.status}`} className="body-6 align-top">
                    <td className="py-3 pr-3 tabular">{formatDate(b.date)}</td>
                    <td className="py-3 pr-3"><span className="title-4 block">{b.event_title}</span><span className="caption-5 text-muted">{b.organizer}</span></td>
                    <td className="py-3 pr-3">{b.items}</td>
                    <td className="py-3 pr-3 text-right tabular">{formatINR(b.total)}</td>
                    <td className="py-3 pr-3"><Badge tone={b.status === "confirmed" ? "good" : b.status === "cancelled_by_vendor" ? "bad" : "neutral"}>{b.status.replaceAll("_", " ")}</Badge></td>
                    <td className="py-3 text-right">{b.status === "confirmed" && <Button size="sm" variant="ghost" onClick={() => { setCancel(b); setReason(""); }}><XCircle size={16} /> Cannot fulfil</Button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card id="quotes" className="scroll-mt-24">
        <CardHeader title="Counteroffers" subtitle="Organizers' Negotiation Agent sends data backed offers" />
        <ul className="space-y-3 px-6 pb-6 pt-3">
          {quotes.length === 0 && <li className="body-6 text-muted">No open counteroffers.</li>}
          {quotes.map((q) => (
            <li key={q.id} className="rounded-xl border border-line bg-white p-4">
              <div className="flex flex-wrap justify-between gap-2"><p className="title-4 text-plum-950">{q.event_title}</p><Badge tone={q.status === "countered" ? "marigold" : q.status === "accepted" ? "good" : "neutral"}>{q.status === "countered" ? "Awaiting your reply" : q.status.replace("_", " ")}</Badge></div>
              <p className="body-6 mt-1 tabular">Quoted {formatINR(q.amount)}{q.counter_amount ? ` · offer ${formatINR(q.counter_amount)} (${Math.round((1 - q.counter_amount / q.amount) * 100)}% less)` : ""}</p>
              {q.counter_message && <details className="mt-2"><summary className="cursor-pointer caption-4 text-plum-700">Read message</summary><p className="caption-2 mt-2 whitespace-pre-line text-plum-900">{q.counter_message}</p></details>}
              {q.status === "countered" && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" loading={busy === `qa${q.id}`} onClick={() => call(`qa${q.id}`, `/api/quotations/${q.id}`, { action: "vendor_accept" }, "Offer accepted")}><CheckCircle size={16} /> Accept</Button>
                  <Button size="sm" variant="secondary" onClick={() => setCounter({ q, amount: String(Math.round((q.amount + (q.counter_amount ?? q.amount)) / 2)), message: "" })}><Handshake size={16} /> Counter</Button>
                  <Button size="sm" variant="ghost" loading={busy === `qr${q.id}`} onClick={() => call(`qr${q.id}`, `/api/quotations/${q.id}`, { action: "vendor_reject" }, "Offer declined")}>Decline</Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Your listings" subtitle="Price changes alert organizers whose plans include the item" action={<Button size="sm" onClick={() => setAdding(true)}><Plus size={16} /> New listing</Button>} />
          <ul className="divide-y divide-line px-6 pb-4 pt-2">
            {listings.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0"><p className="title-4 text-plum-950">{l.title} {!l.active && <Badge>Hidden</Badge>}</p><p className="caption-5 text-muted">{formatINR(l.price)} {unitLabel(l.unit)}{l.stock != null ? ` · stock ${l.stock}` : ""}{l.min_qty > 1 ? ` · min ${l.min_qty}` : ""}</p></div>
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => setEdit(l)}><PencilSimple size={14} /> Edit</Button>
                  <Button size="sm" variant="ghost" loading={busy === `t${l.id}`} onClick={() => call(`t${l.id}`, `/api/vendor/listings/${l.id}`, { active: !l.active }, l.active ? "Listing hidden" : "Listing visible")}>{l.active ? "Hide" : "Show"}</Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardHeader title="Blackout dates" subtitle="Agents never propose you on these days" />
          <div className="px-6 pb-6 pt-3">
            <form onSubmit={async (e) => { e.preventDefault(); if (!bo.date) return show("Choose a date", "error"); if (await call("bo", "/api/vendor/blackouts", { action: "add", ...bo }, `Blocked ${bo.date}`)) setBo({ date: "", reason: "Unavailable" }); }} className="space-y-2">
              <Input type="date" aria-label="Date" value={bo.date} onChange={(e) => setBo({ ...bo, date: e.target.value })} />
              <Input aria-label="Reason" value={bo.reason} onChange={(e) => setBo({ ...bo, reason: e.target.value })} placeholder="Reason" />
              <Button type="submit" size="sm" variant="secondary" loading={busy === "bo"}><CalendarX size={16} /> Block date</Button>
            </form>
            <ul className="mt-4 space-y-1">
              {blackouts.map((b) => <li key={b.id} className="flex items-center justify-between caption-2"><span>{formatDate(b.date)} · {b.reason}</span><button onClick={() => call(`rb${b.id}`, "/api/vendor/blackouts", { action: "remove", id: b.id }, "Date unblocked")} className="rounded p-1 text-muted hover:text-bad" aria-label={`Unblock ${b.date}`}><Trash size={14} /></button></li>)}
            </ul>
          </div>
        </Card>
      </div>

      <Modal open={!!cancel} onClose={() => setCancel(null)} title="Cancel this booking?">
        {cancel && (
          <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (reason.trim().length < 5) return show("Tell the organizer why", "error"); if (await call("cancel", "/api/vendor/bookings", { action: "cancel", eventId: cancel.event_id, reason }, "Booking cancelled. The organizer's Monitoring Agent is arranging a replacement.")) setCancel(null); }}>
            <p className="body-6 text-plum-900">{cancel.event_title} on {formatDate(cancel.date)}: {cancel.items}. The organizer will be notified immediately and offered a replacement to approve.</p>
            <Field label="Reason" htmlFor="c-reason"><Textarea id="c-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Kitchen staff shortage on that date" /></Field>
            <Button type="submit" variant="danger" loading={busy === "cancel"}>Cancel booking</Button>
          </form>
        )}
      </Modal>

      <Modal open={!!edit} onClose={() => setEdit(null)} title="Edit listing">
        {edit && (
          <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await call("edit", `/api/vendor/listings/${edit.id}`, { title: edit.title, description: edit.description, price: Number(edit.price), stock: edit.stock === null ? null : Number(edit.stock) }, "Listing updated")) setEdit(null); }}>
            <Field label="Title" htmlFor="e-title"><Input id="e-title" value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></Field>
            <Field label="Description" htmlFor="e-desc"><Textarea id="e-desc" value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={`Price (${unitLabel(edit.unit)})`} htmlFor="e-price"><Input id="e-price" inputMode="numeric" value={edit.price} onChange={(e) => setEdit({ ...edit, price: Number(e.target.value.replace(/\D/g, "")) })} /></Field>
              {edit.stock !== null && <Field label="Stock" htmlFor="e-stock"><Input id="e-stock" inputMode="numeric" value={edit.stock} onChange={(e) => setEdit({ ...edit, stock: Number(e.target.value.replace(/\D/g, "")) })} /></Field>}
            </div>
            <Button type="submit" loading={busy === "edit"}>Save changes</Button>
          </form>
        )}
      </Modal>

      <Modal open={adding} onClose={() => setAdding(false)} title="New listing">
        <form className="space-y-4" onSubmit={async (e) => {
          e.preventDefault();
          if (nl.title.trim().length < 3 || nl.description.trim().length < 5 || !Number(nl.price)) return show("Add a title, description and price", "error");
          if (await call("add", "/api/vendor/listings", { title: nl.title, description: nl.description, price: Number(nl.price), unit: nl.unit, kind: nl.kind, minQty: Number(nl.minQty) || 1, stock: nl.stock ? Number(nl.stock) : null }, "Listing published")) { setAdding(false); setNl({ title: "", description: "", price: "", unit: "plate", kind: "package", minQty: "1", stock: "" }); }
        }}>
          <Field label="Title" htmlFor="n-title"><Input id="n-title" value={nl.title} onChange={(e) => setNl({ ...nl, title: e.target.value })} /></Field>
          <Field label="Description" htmlFor="n-desc"><Textarea id="n-desc" value={nl.description} onChange={(e) => setNl({ ...nl, description: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Type" htmlFor="n-kind"><Select id="n-kind" value={nl.kind} onChange={(e) => setNl({ ...nl, kind: e.target.value })}><option value="package">Package or menu</option><option value="service">Service</option><option value="rental">Rental item</option><option value="venue">Venue slot</option></Select></Field>
            <Field label="Priced" htmlFor="n-unit"><Select id="n-unit" value={nl.unit} onChange={(e) => setNl({ ...nl, unit: e.target.value })}><option value="plate">Per plate</option><option value="event">Per event</option><option value="day">Per day</option><option value="unit">Per unit</option><option value="set">Per set</option><option value="pair">Per pair</option></Select></Field>
            <Field label="Price (₹)" htmlFor="n-price"><Input id="n-price" inputMode="numeric" value={nl.price} onChange={(e) => setNl({ ...nl, price: e.target.value.replace(/\D/g, "") })} /></Field>
            <Field label="Minimum quantity" htmlFor="n-min"><Input id="n-min" inputMode="numeric" value={nl.minQty} onChange={(e) => setNl({ ...nl, minQty: e.target.value.replace(/\D/g, "") })} /></Field>
            <Field label="Stock (rentals)" htmlFor="n-stock" hint="Leave empty for menus and services"><Input id="n-stock" inputMode="numeric" value={nl.stock} onChange={(e) => setNl({ ...nl, stock: e.target.value.replace(/\D/g, "") })} /></Field>
          </div>
          <Button type="submit" loading={busy === "add"}>Publish listing</Button>
        </form>
      </Modal>

      <Modal open={!!counter} onClose={() => setCounter(null)} title="Counter the offer">
        {counter && (
          <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); const amount = Number(counter.amount); if (!amount) return; if (await call("vc", `/api/quotations/${counter.q.id}`, { action: "vendor_counter", amount, message: counter.message }, "Counteroffer sent")) setCounter(null); }}>
            <p className="caption-2 text-muted">Quoted {formatINR(counter.q.amount)}, organizer offered {formatINR(counter.q.counter_amount ?? 0)}.</p>
            <Field label="Your price (₹ total)" htmlFor="vc-amt"><Input id="vc-amt" inputMode="numeric" value={counter.amount} onChange={(e) => setCounter({ ...counter, amount: e.target.value.replace(/\D/g, "") })} /></Field>
            <Field label="Message" htmlFor="vc-msg"><Textarea id="vc-msg" value={counter.message} onChange={(e) => setCounter({ ...counter, message: e.target.value })} placeholder="Includes serving staff and transport" /></Field>
            <Button type="submit" loading={busy === "vc"}>Send counter</Button>
          </form>
        )}
      </Modal>
    </div>
  );
}
