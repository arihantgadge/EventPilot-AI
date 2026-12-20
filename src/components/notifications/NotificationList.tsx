"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Bell, Checks, CurrencyInr, Handshake, Binoculars, Sparkle, Storefront, Users, WarningCircle } from "@phosphor-icons/react/dist/ssr";
import { relativeTime } from "@/lib/format";
import type { NotificationRow } from "@/lib/repo/notifications";
import { Button, Card, cn, EmptyState } from "../ui";
import { api } from "../ui/client";
import { useCart } from "../AppShell";

const ICON: Record<string, typeof Bell> = {
  plan_ready: Sparkle, booking_confirmed: Checks, vendor_cancelled: WarningCircle, approval_required: WarningCircle, replacement_confirmed: Checks,
  price_change: CurrencyInr, stock_alert: Binoculars, counteroffer: Handshake, rsvp: Users, payment: CurrencyInr, new_booking: Storefront, schedule_conflict: WarningCircle, system: Bell,
};
const FILTERS = [
  { id: "all", label: "All" }, { id: "unread", label: "Unread" }, { id: "action", label: "Needs action" },
  { id: "bookings", label: "Bookings" }, { id: "agents", label: "Agents" },
];

export function NotificationList({ items: initial }: { items: NotificationRow[] }) {
  const [items, setItems] = useState(initial);
  const [filter, setFilter] = useState("all");
  const { refresh } = useCart();
  const router = useRouter();
  const shown = useMemo(() => items.filter((n) => {
    switch (filter) {
      case "unread": return !n.read;
      case "action": return ["approval_required", "vendor_cancelled", "counteroffer", "price_change"].includes(n.type);
      case "bookings": return ["booking_confirmed", "replacement_confirmed", "new_booking", "payment"].includes(n.type);
      case "agents": return ["plan_ready", "stock_alert", "schedule_conflict", "price_change"].includes(n.type);
      default: return true;
    }
  }), [items, filter]);
  const mark = async (ids: number[] | "all") => {
    await api("/api/notifications", { method: "POST", json: { ids } });
    setItems((all) => all.map((n) => (ids === "all" || ids.includes(n.id) ? { ...n, read: 1 } : n)));
    refresh();
    router.refresh();
  };
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-6 py-4">
        <div role="tablist" className="flex flex-wrap gap-1">
          {FILTERS.map((f) => <button key={f.id} role="tab" aria-selected={filter === f.id} onClick={() => setFilter(f.id)} className={cn("rounded-lg px-3 py-1 button-sm transition-colors duration-300 ease-expo", filter === f.id ? "bg-plum-800 text-ivory-50" : "text-plum-800 hover:bg-plum-100")}>{f.label}</button>)}
        </div>
        <Button size="sm" variant="secondary" onClick={() => mark("all")} disabled={!items.some((n) => !n.read)}><Checks size={16} /> Mark all read</Button>
      </div>
      {shown.length === 0 ? <div className="p-6"><EmptyState icon={<Bell size={22} />} title="Nothing here" body="Agent results, bookings, RSVPs and vendor replies appear here." /></div> : (
        <ul className="divide-y divide-line">
          {shown.map((n) => {
            const Icon = ICON[n.type] ?? Bell;
            const urgent = ["approval_required", "vendor_cancelled"].includes(n.type);
            return (
              <li key={n.id} className={cn("flex gap-4 px-6 py-4", !n.read && "bg-marigold-100/40")}>
                <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", urgent ? "bg-bad-bg text-bad" : "bg-plum-100 text-plum-700")}><Icon size={20} weight="fill" /></span>
                <div className="min-w-0 flex-1">
                  <p className="title-4 text-plum-950">{n.title}</p>
                  <p className="body-6 text-plum-900">{n.body}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-3 caption-5 text-muted">
                    <span>{relativeTime(n.created_at)}</span>
                    {n.link && <Link href={n.link} onClick={() => !n.read && mark([n.id])} className="caption-4 text-plum-700 underline">Open</Link>}
                    {!n.read && <button onClick={() => mark([n.id])} className="caption-4 text-plum-700 underline">Mark read</button>}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
