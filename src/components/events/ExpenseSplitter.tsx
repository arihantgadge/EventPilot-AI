"use client";

import { useState } from "react";
import { ArrowRight, Plus, Trash, UserPlus } from "@phosphor-icons/react/dist/ssr";
import { formatINR, relativeTime } from "@/lib/format";
import type { loadExpenseState } from "@/lib/expenses";
import { Badge, Button, Card, CardHeader, cn, EmptyState, Field, Input, Select } from "../ui";
import { api } from "../ui/client";
import { useToast } from "../ui/Toast";

type State = ReturnType<typeof loadExpenseState>;

export function ExpenseSplitter({ eventId, initial }: { eventId: number; initial: State }) {
  const [s, setS] = useState(initial);
  const [person, setPerson] = useState({ name: "", upi: "" });
  const [exp, setExp] = useState({ title: "", amount: "", paidBy: initial.participants[0]?.id ?? 0, splitType: "equal" as "equal" | "shares", splits: Object.fromEntries(initial.participants.map((p) => [String(p.id), 1])) as Record<string, number> });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { show } = useToast();
  const names = Object.fromEntries(s.participants.map((p) => [p.id, p.name]));

  const post = async (body: unknown, done: string) => {
    setBusy(true); setError(null);
    try {
      const next = await api<State>(`/api/events/${eventId}/expenses`, { method: "POST", json: body });
      setS(next);
      setExp((e) => ({ ...e, paidBy: e.paidBy || next.participants[0]?.id || 0, splits: { ...Object.fromEntries(next.participants.map((p) => [String(p.id), 1])), ...e.splits } }));
      show(done);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      return false;
    } finally { setBusy(false); }
  };

  const addExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Math.round(Number(exp.amount));
    if (exp.title.trim().length < 2) return setError("Describe the expense.");
    if (!amount || amount < 1) return setError("Enter an amount in rupees.");
    const splits = Object.fromEntries(Object.entries(exp.splits).filter(([id]) => names[Number(id)]));
    if (await post({ action: "expense", title: exp.title, amount, paidBy: Number(exp.paidBy), splitType: exp.splitType, splits }, `Added ${exp.title}`)) setExp((x) => ({ ...x, title: "", amount: "" }));
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
      <div className="space-y-6 lg:col-span-3">
        <Card className="p-6">
          <CardHeader title="Add an expense" subtitle="Split equally or by shares. Rupee remainders are assigned so totals always match." flush className="mb-4" />
          {s.participants.length < 2 ? <p className="body-6 text-muted">Add at least two people on the right to start splitting.</p> : (
            <form onSubmit={addExpense} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="What for" htmlFor="ex-title" className="sm:col-span-2"><Input id="ex-title" value={exp.title} onChange={(e) => setExp({ ...exp, title: e.target.value })} placeholder="Trophies, printing, cab" /></Field>
                <Field label="Amount (₹)" htmlFor="ex-amt"><Input id="ex-amt" inputMode="numeric" value={exp.amount} onChange={(e) => setExp({ ...exp, amount: e.target.value.replace(/[^\d]/g, "") })} /></Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Paid by" htmlFor="ex-paid"><Select id="ex-paid" value={exp.paidBy} onChange={(e) => setExp({ ...exp, paidBy: Number(e.target.value) })}>{s.participants.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
                <Field label="Split" htmlFor="ex-split"><Select id="ex-split" value={exp.splitType} onChange={(e) => setExp({ ...exp, splitType: e.target.value as "equal" | "shares" })}><option value="equal">Equally among selected</option><option value="shares">By shares</option></Select></Field>
              </div>
              <fieldset>
                <legend className="title-4 mb-2 text-plum-900">{exp.splitType === "equal" ? "Split between" : "Shares per person"}</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {s.participants.map((p) => (
                    <label key={p.id} className="flex items-center justify-between gap-2 rounded-xl border border-line bg-white px-3 py-2 body-6">
                      <span className="flex items-center gap-2">
                        {exp.splitType === "equal" && <input type="checkbox" checked={(exp.splits[String(p.id)] ?? 0) > 0} onChange={(e) => setExp({ ...exp, splits: { ...exp.splits, [String(p.id)]: e.target.checked ? 1 : 0 } })} className="accent-plum-700" />}
                        {p.name}
                      </span>
                      {exp.splitType === "shares" && <input type="number" min={0} max={20} value={exp.splits[String(p.id)] ?? 0} onChange={(e) => setExp({ ...exp, splits: { ...exp.splits, [String(p.id)]: Math.max(0, Number(e.target.value)) } })} className="w-16 rounded-lg border border-line px-2 py-1 text-right" aria-label={`Shares for ${p.name}`} />}
                    </label>
                  ))}
                </div>
              </fieldset>
              {error && <p className="caption-1 text-bad" role="alert">{error}</p>}
              <Button type="submit" loading={busy}><Plus size={16} /> Add expense</Button>
            </form>
          )}
        </Card>
        <Card className="p-6">
          <CardHeader title="Expenses" subtitle={`${s.expenses.length} recorded · ${formatINR(s.total)} total`} flush className="mb-4" />
          {s.expenses.length === 0 ? <EmptyState title="No expenses yet" body="Log shared costs like printing or trophies and see who owes whom." /> : (
            <ul className="divide-y divide-line">
              {s.expenses.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0"><p className="title-4 text-plum-950">{e.title}</p><p className="caption-5 text-muted">Paid by {names[e.paid_by]} · {e.split_type === "equal" ? `split equally among ${Object.keys(e.splits).length}` : "split by shares"} · {relativeTime(e.created_at)}</p></div>
                  <div className="flex items-center gap-2"><span className="body-4 tabular">{formatINR(e.amount)}</span><button onClick={() => post({ action: "delete_expense", expenseId: e.id }, "Expense deleted")} className="rounded-lg p-1 text-muted hover:bg-bad-bg hover:text-bad" aria-label={`Delete ${e.title}`}><Trash size={16} /></button></div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <div className="space-y-6 lg:col-span-2">
        <Card className="p-6">
          <CardHeader title="Settle up" subtitle="Fewest transfers that square everyone" flush className="mb-4" />
          {s.suggested.length === 0 ? <p className="body-5 text-good">Everyone is settled.</p> : (
            <ul className="space-y-2">
              {s.suggested.map((t, i) => (
                <li key={i} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-white px-3 py-2">
                  <span className="body-6">{t.from} <ArrowRight size={12} className="inline" /> {t.to}</span>
                  <span className="flex items-center gap-2"><span className="body-4 tabular">{formatINR(t.amount)}</span><Button size="sm" variant="secondary" onClick={() => post({ action: "settle", fromId: t.fromId, toId: t.toId, amount: t.amount }, `Recorded ${t.from} paid ${t.to}`)}>Mark paid</Button></span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="p-6">
          <CardHeader title="People" flush className="mb-4" />
          <ul className="space-y-2">
            {s.balances.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-2">
                <div><p className="title-4 text-plum-950">{b.name}</p><p className="caption-5 text-muted">Paid {formatINR(b.paid)} · share {formatINR(b.share)}{b.upi ? ` · ${b.upi}` : ""}</p></div>
                <div className="flex items-center gap-1">
                  <Badge tone={b.balance > 0 ? "good" : b.balance < 0 ? "bad" : "neutral"}>{b.balance > 0 ? `gets ${formatINR(b.balance)}` : b.balance < 0 ? `owes ${formatINR(-b.balance)}` : "settled"}</Badge>
                  <button onClick={() => post({ action: "delete_participant", participantId: b.id }, `${b.name} removed`)} className={cn("rounded-lg p-1 text-muted hover:bg-bad-bg hover:text-bad")} aria-label={`Remove ${b.name}`}><Trash size={14} /></button>
                </div>
              </li>
            ))}
          </ul>
          <form onSubmit={async (e) => { e.preventDefault(); if (person.name.trim().length < 2) return setError("Enter a name."); if (await post({ action: "participant", name: person.name, upi: person.upi }, `${person.name} added`)) setPerson({ name: "", upi: "" }); }} className="mt-4 flex flex-wrap gap-2">
            <Input aria-label="Name" value={person.name} onChange={(e) => setPerson({ ...person, name: e.target.value })} placeholder="Name" className="min-w-0 flex-1" />
            <Input aria-label="UPI id" value={person.upi} onChange={(e) => setPerson({ ...person, upi: e.target.value })} placeholder="UPI id (optional)" className="min-w-0 flex-1" />
            <Button type="submit" variant="secondary" loading={busy}><UserPlus size={16} /> Add</Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
