"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Bell, CalendarDots, ChatCircleDots, Columns, GearSix, House, Package, ShoppingCartSimple, SignOut, Sparkle, Storefront, Confetti, SpeakerHifi, Lightning,
} from "@phosphor-icons/react/dist/ssr";
import { cn } from "./ui";
import { api } from "./ui/client";
import { useToast } from "./ui/Toast";
import { formatINR } from "@/lib/format";

export interface ShellEvent { id: number; title: string; date: string; status: string }
interface ShellProps {
  user: { name: string; email: string; role: "organizer" | "vendor" | "admin" };
  events: ShellEvent[];
  aiMode: "claude" | "demo";
  initialUnread: number;
  initialCart: number;
  children: ReactNode;
}

interface CartState {
  count: number;
  total: number;
  activeEventId: number | null;
  events: ShellEvent[];
  setActiveEventId: (id: number | null) => void;
  add: (listingId: number, quantity: number, opts?: { days?: number; title?: string; mode?: "add" | "set" }) => Promise<boolean>;
  refresh: () => Promise<void>;
}

const CartContext = createContext<CartState | null>(null);
export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside AppShell");
  return ctx;
}

const ORGANIZER_NAV = [
  { href: "/dashboard", label: "Dashboard", icon: House },
  { href: "/planner", label: "AI planner", icon: Sparkle },
  { href: "/events", label: "My events", icon: Confetti },
  { href: "/marketplace", label: "Marketplace", icon: Storefront },
  { href: "/rentals", label: "Rentals", icon: SpeakerHifi },
  { href: "/compare", label: "Compare", icon: Columns },
  { href: "/calendar", label: "Calendar", icon: CalendarDots },
  { href: "/assistant", label: "Assistant", icon: ChatCircleDots },
];
const VENDOR_NAV = [
  { href: "/vendor", label: "Vendor dashboard", icon: Package },
  { href: "/marketplace", label: "Marketplace", icon: Storefront },
];

export function AppShell({ user, events, aiMode, initialUnread, initialCart, children }: ShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { show } = useToast();
  const [menuOpen, setMenuOpen] = useState(false);
  const [unread, setUnread] = useState(initialUnread);
  const [count, setCount] = useState(initialCart);
  const [total, setTotal] = useState(0);
  const upcoming = useMemo(() => events.filter((e) => e.status !== "completed" && e.status !== "cancelled"), [events]);
  const [activeEventId, setActive] = useState<number | null>(null);
  const nav = user.role === "vendor" ? VENDOR_NAV : ORGANIZER_NAV;

  useEffect(() => {
    const stored = Number(localStorage.getItem("ep_active_event"));
    const valid = upcoming.find((e) => e.id === stored);
    setActive(valid ? valid.id : upcoming[0]?.id ?? null);
  }, [upcoming]);

  useEffect(() => setMenuOpen(false), [pathname]);

  const refresh = useCallback(async () => {
    try {
      const data = await api<{ unread: number; cart: number }>("/api/notifications?limit=1");
      setUnread(data.unread);
      setCount(data.cart);
      if (user.role !== "vendor") {
        const cart = await api<{ totals: { total: number } }>("/api/cart");
        setTotal(cart.totals.total);
      }
    } catch { /* offline or signed out: keep last values */ }
  }, [user.role]);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 20000);
    return () => clearInterval(t);
  }, [refresh, pathname]);

  const setActiveEventId = (id: number | null) => {
    setActive(id);
    if (id) localStorage.setItem("ep_active_event", String(id));
  };

  const add: CartState["add"] = async (listingId, quantity, opts) => {
    try {
      const res = await api<{ count: number; totals: { total: number } }>("/api/cart", { method: "POST", json: { listingId, quantity, eventId: activeEventId, days: opts?.days ?? 1, mode: opts?.mode ?? "add" } });
      setCount(res.count);
      setTotal(res.totals.total);
      show(`${opts?.title ?? "Item"} added to cart${activeEventId ? ` for ${upcoming.find((e) => e.id === activeEventId)?.title}` : ""}`);
      return true;
    } catch (err) {
      show(err instanceof Error ? err.message : "Could not add to cart", "error");
      return false;
    }
  };

  const logout = async () => {
    await api("/api/auth/logout", { method: "POST" }).catch(() => null);
    router.push("/");
    router.refresh();
  };

  const isActive = (href: string) => pathname === href || (href !== "/dashboard" && pathname.startsWith(`${href}/`)) || (href === "/events" && pathname.startsWith("/events"));
  const showCartBar = user.role !== "vendor" && count > 0 && ["/marketplace", "/rentals", "/vendors", "/listings", "/compare"].some((p) => pathname.startsWith(p));

  const navLinks = (mobile: boolean) => nav.map((item, i) => {
    const Icon = item.icon;
    const active = isActive(item.href);
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "group flex items-center gap-3 rounded-xl px-3 py-2 title-4 transition-colors duration-300 ease-expo",
          active ? "bg-plum-700 text-ivory-50" : "text-plum-200 hover:bg-plum-800 hover:text-ivory-50",
          mobile && "title-2 animate-[rise_500ms_var(--ease-out-expo)_both] py-3",
        )}
        style={mobile ? { animationDelay: `${Math.min(i * 60, 400)}ms` } : undefined}
      >
        <Icon size={20} weight={active ? "fill" : "regular"} className={active ? "text-marigold-400" : ""} />
        {item.label}
      </Link>
    );
  });

  return (
    <CartContext.Provider value={{ count, total, activeEventId, events: upcoming, setActiveEventId, add, refresh }}>
      <div className="min-h-dvh lg:pl-64">
        <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col bg-plum-900 lg:flex" aria-label="Primary">
          <Link href={user.role === "vendor" ? "/vendor" : "/dashboard"} className="flex items-center gap-2 px-6 py-6">
            <Logo />
          </Link>
          <nav className="scrollbar-thin flex-1 space-y-1 overflow-y-auto px-3">{navLinks(false)}</nav>
          <div className="space-y-3 border-t border-plum-800 p-4">
            <ModeBadge mode={aiMode} />
            <div className="flex items-center gap-3">
              <div className="flex size-9 items-center justify-center rounded-full bg-marigold-500 caption-3 text-plum-950">{user.name.split(" ").map((p) => p[0]).slice(0, 2).join("")}</div>
              <div className="min-w-0 flex-1">
                <p className="title-4 truncate text-ivory-50">{user.name}</p>
                <p className="caption-5 truncate text-plum-300">{user.email}</p>
              </div>
              <button onClick={logout} className="rounded-lg p-2 text-plum-300 hover:bg-plum-800 hover:text-ivory-50" aria-label="Sign out"><SignOut size={18} /></button>
            </div>
          </div>
        </aside>

        <header className="sticky top-0 z-30 px-4 pt-3 lg:px-8">
          <div className="flex items-center gap-2 rounded-2xl border border-line bg-ivory-50/80 px-3 py-2 shadow-sm backdrop-blur-md">
            <button onClick={() => setMenuOpen((o) => !o)} className="relative flex size-10 items-center justify-center rounded-xl text-plum-900 hover:bg-ivory-200 lg:hidden" aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen}>
              <span className={cn("absolute h-0.5 w-5 rounded bg-current transition-transform duration-500 ease-expo", menuOpen ? "rotate-45" : "-translate-y-1.5")} />
              <span className={cn("absolute h-0.5 w-5 rounded bg-current transition-opacity duration-300 ease-expo", menuOpen ? "opacity-0" : "opacity-100")} />
              <span className={cn("absolute h-0.5 w-5 rounded bg-current transition-transform duration-500 ease-expo", menuOpen ? "-rotate-45" : "translate-y-1.5")} />
            </button>
            <Link href="/dashboard" className="lg:hidden"><Logo dark /></Link>
            <div className="flex-1" />
            {user.role !== "vendor" && (
              <Link href="/planner" className="hidden items-center gap-2 rounded-xl bg-plum-800 px-3 py-2 button-sm text-ivory-50 transition-colors duration-300 ease-expo hover:bg-plum-700 sm:inline-flex">
                <Sparkle size={16} weight="fill" className="text-marigold-400" /> Plan with AI
              </Link>
            )}
            <Link href="/notifications" className="relative rounded-xl p-2 text-plum-900 hover:bg-ivory-200" aria-label={`Notifications, ${unread} unread`}>
              <Bell size={22} weight={pathname === "/notifications" ? "fill" : "regular"} />
              {unread > 0 && <span className="absolute -right-0.5 -top-0.5 flex min-w-5 items-center justify-center rounded-full bg-bad px-1 caption-3 text-white">{unread > 99 ? "99+" : unread}</span>}
            </Link>
            {user.role !== "vendor" && (
              <Link href="/cart" className="relative rounded-xl p-2 text-plum-900 hover:bg-ivory-200" aria-label={`Cart, ${count} items`}>
                <ShoppingCartSimple size={22} weight={pathname === "/cart" ? "fill" : "regular"} />
                {count > 0 && <span className="absolute -right-0.5 -top-0.5 flex min-w-5 items-center justify-center rounded-full bg-marigold-500 px-1 caption-3 text-plum-950">{count}</span>}
              </Link>
            )}
            <Link href="/settings" className="hidden rounded-xl p-2 text-plum-900 hover:bg-ivory-200 sm:block" aria-label="Settings"><GearSix size={22} weight={pathname === "/settings" ? "fill" : "regular"} /></Link>
          </div>
        </header>

        {menuOpen && (
          <div className="fixed inset-0 z-50 flex flex-col bg-plum-950/95 px-6 pb-8 pt-6 backdrop-blur-xl lg:hidden animate-[fade_300ms_var(--ease-out-expo)_both]" role="dialog" aria-label="Menu">
            <div className="mb-8 flex items-center justify-between">
              <Logo />
              <button onClick={() => setMenuOpen(false)} className="relative flex size-10 items-center justify-center rounded-xl text-ivory-50" aria-label="Close menu">
                <span className="absolute h-0.5 w-5 rotate-45 rounded bg-current" />
                <span className="absolute h-0.5 w-5 -rotate-45 rounded bg-current" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto">
              {navLinks(true)}
              <Link href="/notifications" className="flex items-center gap-3 rounded-xl px-3 py-3 title-2 text-plum-200 hover:bg-plum-800"><Bell size={20} /> Notifications</Link>
              <Link href="/settings" className="flex items-center gap-3 rounded-xl px-3 py-3 title-2 text-plum-200 hover:bg-plum-800"><GearSix size={20} /> Settings</Link>
            </nav>
            <div className="space-y-3">
              <ModeBadge mode={aiMode} />
              <button onClick={logout} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 title-3 text-plum-200 hover:bg-plum-800"><SignOut size={20} /> Sign out</button>
            </div>
          </div>
        )}

        <main id="main" className="px-4 pb-32 pt-6 lg:px-8">{children}</main>

        {showCartBar && (
          <div className="fixed inset-x-0 bottom-4 z-30 flex justify-center px-4 lg:pl-64">
            <Link href="/cart" className="flex w-full max-w-xl items-center justify-between gap-3 rounded-2xl bg-plum-800 px-4 py-3 text-ivory-50 shadow-2xl transition-transform duration-500 ease-expo hover:-translate-y-0.5 animate-[rise_500ms_var(--ease-out-expo)_both]">
              <span className="flex items-center gap-3">
                <span className="flex size-9 items-center justify-center rounded-xl bg-plum-700"><ShoppingCartSimple size={20} weight="fill" className="text-marigold-400" /></span>
                <span>
                  <span className="body-4 block">{count} item{count === 1 ? "" : "s"} · {formatINR(total)}</span>
                  <span className="caption-5 block text-plum-200">{activeEventId ? `For ${upcoming.find((e) => e.id === activeEventId)?.title ?? "your event"}` : "Assign items to an event at checkout"}</span>
                </span>
              </span>
              <span className="button-sm flex items-center gap-1 rounded-xl bg-marigold-500 px-3 py-2 text-plum-950">View cart</span>
            </Link>
          </div>
        )}
      </div>
    </CartContext.Provider>
  );
}

function ModeBadge({ mode }: { mode: "claude" | "demo" }) {
  return mode === "claude" ? (
    <div className="flex items-center gap-2 rounded-xl bg-plum-800 px-3 py-2 caption-4 text-plum-100"><Lightning size={14} weight="fill" className="text-marigold-400" /> Claude connected</div>
  ) : (
    <Link href="/settings#ai" className="flex items-center gap-2 rounded-xl border border-marigold-500/40 bg-marigold-500/10 px-3 py-2 caption-4 text-marigold-200 hover:bg-marigold-500/20">
      <span className="size-2 rounded-full bg-marigold-400" /> Demonstration mode
    </Link>
  );
}

export function Logo({ dark }: { dark?: boolean }) {
  return (
    <span className="flex items-center gap-2">
      <svg viewBox="0 0 32 32" className="size-8" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill="#F2A516" />
        <path d="M9 21.5 16 8l7 13.5-7-3.6-7 3.6Z" fill="#2A1638" />
        <circle cx="16" cy="23.5" r="1.8" fill="#2A1638" />
      </svg>
      <span className={cn("title-2 whitespace-nowrap", dark ? "text-plum-950" : "text-ivory-50")}>EventPilot <span className="text-marigold-500">AI</span></span>
    </span>
  );
}
