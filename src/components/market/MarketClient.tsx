"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Columns, MagnifyingGlass, Minus, Plus, X } from "@phosphor-icons/react/dist/ssr";
import { CATEGORIES, CATEGORY_LABELS, CITIES } from "@/lib/types";
import { useCart } from "../AppShell";
import { Button, buttonClass, cn, Input, Select } from "../ui";

export function AddToCart({ listingId, title, minQty = 1, stock, unit, suggested, compact }: { listingId: number; title: string; minQty?: number; stock?: number | null; unit: string; suggested?: number; compact?: boolean }) {
  const { add, events, activeEventId, setActiveEventId } = useCart();
  const start = Math.max(minQty, suggested ?? minQty);
  const [qty, setQty] = useState(start);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const step = unit === "plate" || unit === "unit" && minQty >= 10 ? 10 : 1;
  const clamp = (n: number) => Math.max(minQty, stock != null ? Math.min(stock, n) : n);
  const submit = async () => {
    setBusy(true);
    const ok = await add(listingId, qty, { title, mode: "set" });
    setBusy(false);
    if (ok) setOpen(false);
  };
  if (!open) {
    return <Button size="sm" variant="secondary" className={cn("border-plum-700 text-plum-800", compact ? "" : "w-full")} onClick={() => setOpen(true)}><Plus size={14} weight="bold" /> Add</Button>;
  }
  return (
    <div className="space-y-2 rounded-xl border border-plum-200 bg-plum-50 p-2">
      <div className="flex items-center justify-between gap-2">
        <button onClick={() => setQty((q) => clamp(q - step))} className="flex size-8 items-center justify-center rounded-lg bg-plum-800 text-ivory-50 active:scale-95" aria-label="Decrease quantity"><Minus size={14} weight="bold" /></button>
        <label className="sr-only" htmlFor={`qty-${listingId}`}>Quantity</label>
        <input id={`qty-${listingId}`} inputMode="numeric" value={qty} onChange={(e) => setQty(clamp(Number(e.target.value.replace(/\D/g, "")) || minQty))} className="w-16 rounded-lg border border-line bg-white px-2 py-1 text-center body-4 tabular" />
        <button onClick={() => setQty((q) => clamp(q + step))} className="flex size-8 items-center justify-center rounded-lg bg-plum-800 text-ivory-50 active:scale-95" aria-label="Increase quantity"><Plus size={14} weight="bold" /></button>
      </div>
      {events.length > 0 && (
        <select aria-label="Event for this item" value={activeEventId ?? ""} onChange={(e) => setActiveEventId(Number(e.target.value) || null)} className="w-full rounded-lg border border-line bg-white px-2 py-1 caption-2">
          {events.map((ev) => <option key={ev.id} value={ev.id}>For {ev.title}</option>)}
        </select>
      )}
      <div className="flex gap-1">
        <Button size="sm" className="flex-1" onClick={submit} loading={busy}>Add {qty}</Button>
        <button onClick={() => setOpen(false)} className="rounded-lg px-2 text-muted hover:bg-ivory-200" aria-label="Cancel"><X size={14} /></button>
      </div>
    </div>
  );
}

const KEY = "ep_compare";
function readCompare(): number[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { return []; }
}

export function CompareToggle({ vendorId, name }: { vendorId: number; name: string }) {
  const [ids, setIds] = useState<number[]>([]);
  useEffect(() => {
    const sync = () => setIds(readCompare());
    sync();
    window.addEventListener("ep-compare", sync);
    return () => window.removeEventListener("ep-compare", sync);
  }, []);
  const on = ids.includes(vendorId);
  const toggle = () => {
    const cur = readCompare();
    const next = on ? cur.filter((i) => i !== vendorId) : [...cur, vendorId].slice(-4);
    localStorage.setItem(KEY, JSON.stringify(next));
    window.dispatchEvent(new Event("ep-compare"));
  };
  return (
    <label className="flex cursor-pointer items-center gap-2 caption-4 text-plum-800">
      <input type="checkbox" checked={on} onChange={toggle} className="size-4 accent-plum-700" aria-label={`Compare ${name}`} /> Compare
    </label>
  );
}

export function CompareTray() {
  const [ids, setIds] = useState<number[]>([]);
  useEffect(() => {
    const sync = () => setIds(readCompare());
    sync();
    window.addEventListener("ep-compare", sync);
    return () => window.removeEventListener("ep-compare", sync);
  }, []);
  if (ids.length === 0) return null;
  return (
    <div className="fixed bottom-24 right-4 z-30 flex items-center gap-2 rounded-2xl bg-plum-950 px-3 py-2 text-ivory-50 shadow-xl lg:bottom-6 animate-[rise_500ms_var(--ease-out-expo)_both]">
      <Columns size={18} className="text-marigold-400" />
      <span className="caption-1">{ids.length} selected</span>
      <Link href={`/compare?ids=${ids.join(",")}`} className={buttonClass("primary", "sm")}>Compare</Link>
      <button onClick={() => { localStorage.setItem(KEY, "[]"); window.dispatchEvent(new Event("ep-compare")); }} className="rounded p-1 text-plum-300 hover:text-white" aria-label="Clear comparison"><X size={14} /></button>
    </div>
  );
}

export function MarketFilters({ showCategory = true }: { showCategory?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value); else next.delete(key);
    router.push(`${pathname}?${next.toString()}`, { scroll: false });
  };
  return (
    <div className="space-y-4">
      <form onSubmit={(e) => { e.preventDefault(); set("q", q); }} className="flex flex-wrap gap-2">
        <div className="relative min-w-0 flex-1">
          <MagnifyingGlass size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
          <Input aria-label="Search the marketplace" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search venues, menus, speakers, themes…" className="pl-10" />
        </div>
        <Select aria-label="City" value={params.get("city") ?? ""} onChange={(e) => set("city", e.target.value)} className="w-36"><option value="">All cities</option>{CITIES.map((c) => <option key={c}>{c}</option>)}</Select>
        <Select aria-label="Sort" value={params.get("sort") ?? ""} onChange={(e) => set("sort", e.target.value)} className="w-40"><option value="">Top rated</option><option value="price">Lowest price</option><option value="reviews">Most reviewed</option></Select>
        <Input aria-label="Available on date" type="date" value={params.get("date") ?? ""} onChange={(e) => set("date", e.target.value)} className="w-44" />
        <Button type="submit" variant="plum">Search</Button>
      </form>
      {showCategory && (
        <div className="scrollbar-thin -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {(["", ...CATEGORIES] as const).map((c) => {
            const active = (params.get("category") ?? "") === c;
            return <button key={c || "all"} onClick={() => set("category", c)} aria-pressed={active} className={cn("shrink-0 rounded-full border px-3 py-2 button-sm transition-colors duration-300 ease-expo", active ? "border-plum-800 bg-plum-800 text-ivory-50" : "border-line bg-white text-plum-800 hover:bg-plum-50")}>{c ? CATEGORY_LABELS[c] : "All"}</button>;
          })}
        </div>
      )}
    </div>
  );
}
