"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { EnvelopeSimple, MagnifyingGlass, Plus, Trash, UploadSimple } from "@phosphor-icons/react/dist/ssr";
import type { Guest } from "@/lib/repo/guests";
import { Badge, Button, Card, cn, EmptyState, Field, Input, Select, Textarea } from "../ui";
import { api, Modal } from "../ui/client";
import { useToast } from "../ui/Toast";

const RSVP_TONE = { yes: "good", no: "bad", maybe: "warn", pending: "neutral" } as const;

export function GuestManager({ eventId, guests }: { eventId: number; guests: Guest[] }) {
  const router = useRouter();
  const { show } = useToast();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | Guest["rsvp"]>("all");
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", phone: "", group: "General", dietary: "veg", plusOnes: 0 });
  const [csv, setCsv] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const shown = useMemo(() => guests.filter((g) => (filter === "all" || g.rsvp === filter) && (q === "" || `${g.name} ${g.email ?? ""} ${g.group_name}`.toLowerCase().includes(q.toLowerCase()))), [guests, q, filter]);

  const call = async (body: unknown, done: string) => {
    setBusy(true); setError(null);
    try {
      await api(`/api/events/${eventId}/guests`, { method: "POST", json: body });
      show(done);
      router.refresh();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      return false;
    } finally { setBusy(false); }
  };

  const patch = async (g: Guest, body: Record<string, unknown>) => {
    try { await api(`/api/events/${eventId}/guests/${g.id}`, { method: "PATCH", json: body }); router.refresh(); }
    catch (err) { show(err instanceof Error ? err.message : "Update failed", "error"); }
  };
  const remove = async (g: Guest) => {
    if (!confirm(`Remove ${g.name} from the guest list?`)) return;
    try { await api(`/api/events/${eventId}/guests/${g.id}`, { method: "DELETE" }); show(`${g.name} removed`); router.refresh(); }
    catch (err) { show(err instanceof Error ? err.message : "Delete failed", "error"); }
  };

  const pendingInvites = guests.filter((g) => !g.invited_at).length;

  return (
    <Card className="p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <MagnifyingGlass size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
            <Input aria-label="Search guests" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search guests" className="w-56 pl-9" />
          </div>
          <Select aria-label="Filter by RSVP" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} className="w-36">
            <option value="all">All RSVPs</option><option value="yes">Yes</option><option value="maybe">Maybe</option><option value="no">No</option><option value="pending">Pending</option>
          </Select>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => setImporting(true)}><UploadSimple size={16} /> Import list</Button>
          <Button size="sm" variant="secondary" disabled={pendingInvites === 0 || busy} onClick={() => call({ action: "invite", ids: "pending" }, `Invitations sent to ${pendingInvites} guests`)}><EnvelopeSimple size={16} /> Send {pendingInvites} invitation{pendingInvites === 1 ? "" : "s"}</Button>
          <Button size="sm" onClick={() => setAdding(true)}><Plus size={16} /> Add guest</Button>
        </div>
      </div>

      {guests.length === 0 ? (
        <div className="mt-6"><EmptyState title="No guests yet" body="Add guests one by one or paste a list from a spreadsheet. Each guest gets a personal RSVP link and QR pass." action={<Button onClick={() => setImporting(true)}>Import a list</Button>} /></div>
      ) : (
        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[760px] text-left">
            <thead><tr className="caption-3 uppercase tracking-wide text-muted"><th className="py-2 pr-3">Guest</th><th className="py-2 pr-3">Group</th><th className="py-2 pr-3">RSVP</th><th className="py-2 pr-3">Diet</th><th className="py-2 pr-3">+1</th><th className="py-2 pr-3">Invite</th><th className="py-2"><span className="sr-only">Actions</span></th></tr></thead>
            <tbody className="divide-y divide-line">
              {shown.map((g) => (
                <tr key={g.id} className="body-6">
                  <td className="py-2 pr-3"><span className="title-4 block text-plum-950">{g.name}</span><span className="caption-5 text-muted">{g.email ?? g.phone ?? "No contact"}</span></td>
                  <td className="py-2 pr-3">{g.group_name}</td>
                  <td className="py-2 pr-3">
                    <label className="sr-only" htmlFor={`rsvp-${g.id}`}>RSVP for {g.name}</label>
                    <select id={`rsvp-${g.id}`} value={g.rsvp} onChange={(e) => patch(g, { rsvp: e.target.value })} className={cn("rounded-lg border-0 px-2 py-1 caption-3", { yes: "bg-good-bg text-good", no: "bg-bad-bg text-bad", maybe: "bg-warn-bg text-warn", pending: "bg-ivory-200 text-plum-900" }[g.rsvp])}>
                      <option value="pending">Pending</option><option value="yes">Yes</option><option value="maybe">Maybe</option><option value="no">No</option>
                    </select>
                  </td>
                  <td className="py-2 pr-3 capitalize">{g.dietary.replace("_", " ")}</td>
                  <td className="py-2 pr-3 tabular">{g.plus_ones}</td>
                  <td className="py-2 pr-3">{g.invited_at ? <Badge tone="plum">Sent</Badge> : <button onClick={() => call({ action: "invite", ids: [g.id] }, `Invitation sent to ${g.name}`)} className="caption-4 text-plum-700 underline">Send</button>}</td>
                  <td className="py-2 text-right">
                    <a href={`/rsvp/${g.qr_token}`} target="_blank" rel="noreferrer" className="mr-2 caption-4 text-plum-700 underline">RSVP link</a>
                    <button onClick={() => remove(g)} className="rounded-lg p-1 text-muted hover:bg-bad-bg hover:text-bad" aria-label={`Remove ${g.name}`}><Trash size={16} /></button>
                  </td>
                </tr>
              ))}
              {shown.length === 0 && <tr><td colSpan={7} className="py-6 text-center body-6 text-muted">No guests match this filter.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={adding} onClose={() => setAdding(false)} title="Add a guest">
        <form className="space-y-4" onSubmit={async (e) => {
          e.preventDefault();
          if (form.name.trim().length < 2) { setError("Enter the guest's name."); return; }
          if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) { setError("Enter a valid email or leave it empty."); return; }
          if (await call({ action: "add", ...form }, `${form.name} added`)) { setAdding(false); setForm({ name: "", email: "", phone: "", group: form.group, dietary: "veg", plusOnes: 0 }); }
        }}>
          <Field label="Name" htmlFor="g-name"><Input id="g-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Email" htmlFor="g-email"><Input id="g-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
            <Field label="Phone" htmlFor="g-phone"><Input id="g-phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
            <Field label="Group" htmlFor="g-group"><Input id="g-group" value={form.group} onChange={(e) => setForm({ ...form, group: e.target.value })} /></Field>
            <Field label="Diet" htmlFor="g-diet"><Select id="g-diet" value={form.dietary} onChange={(e) => setForm({ ...form, dietary: e.target.value })}><option value="veg">Veg</option><option value="jain">Jain</option><option value="vegan">Vegan</option><option value="non_veg">Non veg</option></Select></Field>
          </div>
          <Field label="Plus ones" htmlFor="g-plus"><Input id="g-plus" type="number" min={0} max={5} value={form.plusOnes} onChange={(e) => setForm({ ...form, plusOnes: Number(e.target.value) })} /></Field>
          {error && <p className="caption-1 text-bad" role="alert">{error}</p>}
          <Button type="submit" loading={busy} className="w-full">Add guest</Button>
        </form>
      </Modal>

      <Modal open={importing} onClose={() => setImporting(false)} title="Import guests">
        <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await call({ action: "import", csv }, "Guest list imported")) { setImporting(false); setCsv(""); } }}>
          <Field label="Paste one guest per line" htmlFor="csv" hint="Format: name, email, phone, group. Copy straight from Excel or Google Sheets.">
            <Textarea id="csv" rows={8} value={csv} onChange={(e) => setCsv(e.target.value)} placeholder={"Rohit Pawar, rohit@example.com, 9822012345, Section A\nNeha Joshi, neha@example.com, , Faculty"} />
          </Field>
          {error && <p className="caption-1 text-bad" role="alert">{error}</p>}
          <Button type="submit" loading={busy} className="w-full" disabled={csv.trim().length < 2}>Import</Button>
        </form>
      </Modal>
    </Card>
  );
}
export { RSVP_TONE };
