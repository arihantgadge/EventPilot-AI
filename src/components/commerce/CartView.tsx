"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Minus, Plus, ShoppingCartSimple, Trash, Warning } from "@phosphor-icons/react/dist/ssr";
import { formatINR, unitLabel } from "@/lib/format";
import type { CartLine } from "@/lib/repo/cart";
import { useCart } from "../AppShell";
import { Button, Card, EmptyState, LinkButton } from "../ui";
import { api, EventImage } from "../ui/client";
import { useToast } from "../ui/Toast";

interface Totals { subtotal: number; deposits: number; platformFee: number; total: number; payableNow: number; priceChanges: number }

export function CartView({ initialLines, initialTotals, issues, events }: { initialLines: CartLine[]; initialTotals: Totals; issues: { lineId: number; reason: string }[]; events: { id: number; title: string; date: string; budget: number }[] }) {
  const [lines, setLines] = useState(initialLines);
  const [totals, setTotals] = useState(initialTotals);
  const [busy, setBusy] = useState<number | null>(null);
  const { refresh } = useCart();
  const { show } = useToast();
  const router = useRouter();

  const update = async (id: number, body: Record<string, unknown> | null) => {
    setBusy(id);
    try {
      const res = await api<{ lines: CartLine[]; totals: Totals }>(`/api/cart/${id}`, { method: body ? "PATCH" : "DELETE", json: body ?? undefined });
      setLines(res.lines); setTotals(res.totals);
      refresh();
      router.refresh();
    } catch (err) { show(err instanceof Error ? err.message : "Update failed", "error"); }
    finally { setBusy(null); }
  };

  if (lines.length === 0) return <EmptyState icon={<ShoppingCartSimple size={22} />} title="Your cart is empty" body="Choose a package from the AI planner or add items from the marketplace." action={<div className="flex gap-2"><LinkButton href="/planner">Plan with AI</LinkButton><LinkButton href="/marketplace" variant="secondary">Browse marketplace</LinkButton></div>} />;

  const groups = new Map<string, CartLine[]>();
  for (const l of lines) groups.set(l.event_title ?? "Not assigned to an event", [...(groups.get(l.event_title ?? "Not assigned to an event") ?? []), l]);
  const issueFor = (id: number) => issues.find((i) => i.lineId === id)?.reason;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        {[...groups.entries()].map(([title, group]) => {
          const ev = events.find((e) => e.title === title);
          const sub = group.reduce((s, l) => s + l.unit_price * l.quantity * l.days, 0);
          return (
            <Card key={title} className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-ivory-200 px-6 py-3">
                <p className="title-3 text-plum-950">{title}</p>
                {ev && <p className={`caption-2 tabular ${sub > ev.budget ? "text-bad" : "text-muted"}`}>{formatINR(sub)} of {formatINR(ev.budget)} budget</p>}
              </div>
              <ul className="divide-y divide-line">
                {group.map((l) => (
                  <li key={l.id} className="flex gap-4 px-6 py-4">
                    <EventImage src={l.image} alt={l.title} className="size-16 shrink-0 rounded-xl" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <Link href={`/listings/${l.listing_id}`} className="title-4 text-plum-950 hover:underline">{l.title}</Link>
                          <p className="caption-5 text-muted"><Link href={`/vendors/${l.vendor_slug}`} className="hover:underline">{l.vendor_name}</Link> · {formatINR(l.unit_price)} {unitLabel(l.unit)}{l.price !== l.unit_price ? ` (list ${formatINR(l.price)}, negotiated)` : ""}</p>
                        </div>
                        <p className="body-4 tabular text-plum-950">{formatINR(l.unit_price * l.quantity * l.days)}</p>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-3">
                        <div className="flex items-center gap-1">
                          <button disabled={busy === l.id} onClick={() => update(l.id, { quantity: l.quantity - (l.unit === "plate" ? 10 : 1) })} className="flex size-7 items-center justify-center rounded-lg border border-line bg-white hover:bg-ivory-200" aria-label={`Decrease ${l.title}`}><Minus size={12} /></button>
                          <span className="w-12 text-center body-4 tabular">{l.quantity}</span>
                          <button disabled={busy === l.id} onClick={() => update(l.id, { quantity: l.quantity + (l.unit === "plate" ? 10 : 1) })} className="flex size-7 items-center justify-center rounded-lg border border-line bg-white hover:bg-ivory-200" aria-label={`Increase ${l.title}`}><Plus size={12} /></button>
                        </div>
                        {l.kind === "rental" && l.unit === "day" && (
                          <label className="flex items-center gap-1 caption-2">Days <input type="number" min={1} max={14} value={l.days} onChange={(e) => update(l.id, { days: Number(e.target.value) })} className="w-14 rounded-lg border border-line px-2 py-1" /></label>
                        )}
                        <select aria-label={`Event for ${l.title}`} value={l.event_id ?? ""} onChange={(e) => update(l.id, { eventId: Number(e.target.value) || null })} className="rounded-lg border border-line bg-white px-2 py-1 caption-2">
                          <option value="">Choose event</option>
                          {events.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
                        </select>
                        <button onClick={() => update(l.id, null)} className="ml-auto rounded-lg p-1 text-muted hover:bg-bad-bg hover:text-bad" aria-label={`Remove ${l.title}`}><Trash size={16} /></button>
                      </div>
                      {l.deposit > 0 && <p className="caption-5 mt-1 text-muted">Refundable deposit {formatINR(l.deposit * l.quantity)}</p>}
                      {issueFor(l.id) && <p className="caption-1 mt-1 flex items-center gap-1 text-bad"><Warning size={14} weight="fill" /> {issueFor(l.id)}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          );
        })}
      </div>
      <Card className="h-fit p-6 lg:sticky lg:top-24">
        <h2 className="heading-6 text-plum-950">Order summary</h2>
        <dl className="mt-4 space-y-2 body-6">
          <div className="flex justify-between"><dt className="text-muted">Items ({lines.length})</dt><dd className="tabular">{formatINR(totals.subtotal)}</dd></div>
          <div className="flex justify-between"><dt className="text-muted">Platform fee (1%, max ₹499)</dt><dd className="tabular">{formatINR(totals.platformFee)}</dd></div>
          <div className="flex justify-between"><dt className="text-muted">Refundable deposits</dt><dd className="tabular">{formatINR(totals.deposits)}</dd></div>
          <div className="flex justify-between border-t border-line pt-2 body-1"><dt>Pay now</dt><dd className="tabular">{formatINR(totals.payableNow)}</dd></div>
        </dl>
        <p className="caption-5 mt-2 text-muted">All vendor prices include GST. Deposits return after equipment is collected.</p>
        {issues.length > 0 && <p className="caption-1 mt-3 rounded-lg bg-bad-bg px-3 py-2 text-bad">Resolve {issues.length} item issue{issues.length === 1 ? "" : "s"} before checkout.</p>}
        <LinkButton href="/checkout" className="mt-4 w-full" aria-disabled={issues.length > 0} onClick={(e) => { if (issues.length) e.preventDefault(); }}>Proceed to checkout</LinkButton>
        <Button variant="ghost" size="sm" className="mt-2 w-full" onClick={async () => { await api("/api/cart", { method: "DELETE" }); setLines([]); refresh(); router.refresh(); }}>Empty cart</Button>
      </Card>
    </div>
  );
}
