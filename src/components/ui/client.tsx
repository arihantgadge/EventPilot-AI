"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "@phosphor-icons/react/dist/ssr";
import { cn } from "./index";

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className={cn("m-auto w-[calc(100%-2rem)] rounded-2xl border border-line bg-ivory-50 p-0 text-ink shadow-2xl backdrop:bg-plum-950/50 backdrop:backdrop-blur-sm", wide ? "max-w-3xl" : "max-w-lg")}
    >
      {open && (
        <div className="animate-[rise_500ms_var(--ease-out-expo)_both]">
          <div className="flex items-center justify-between border-b border-line px-6 py-4">
            <h2 className="heading-6 text-plum-950">{title}</h2>
            <button onClick={onClose} className="rounded-lg p-1 text-muted hover:bg-ivory-200 hover:text-plum-900" aria-label="Close dialog"><X size={20} /></button>
          </div>
          <div className="max-h-[75dvh] overflow-y-auto px-6 py-6">{children}</div>
        </div>
      )}
    </dialog>
  );
}

export function Tabs({ tabs, initial, onChange }: { tabs: { id: string; label: ReactNode }[]; initial?: string; onChange?: (id: string) => void }) {
  const [active, setActive] = useState(initial ?? tabs[0]?.id);
  return (
    <div role="tablist" className="inline-flex flex-wrap gap-1 rounded-xl border border-line bg-ivory-50 p-1">
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={active === t.id}
          onClick={() => { setActive(t.id); onChange?.(t.id); }}
          className={cn("rounded-lg px-3 py-2 button-sm transition-colors duration-300 ease-expo", active === t.id ? "bg-plum-800 text-ivory-50" : "text-plum-800 hover:bg-plum-100")}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

/** Image with a graceful flat fallback when offline or blocked. */
export function EventImage({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return <div className={cn("flex items-center justify-center bg-plum-100 text-plum-400", className)} role="img" aria-label={alt}><span className="caption-4 px-2 text-center">{alt}</span></div>;
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} className={cn("object-cover", className)} loading="lazy" onError={() => setFailed(true)} />;
}

/** Scroll reveal: rises 32px and fades in once, using IntersectionObserver. */
export function Reveal({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setVisible(true); io.disconnect(); }
    }, { rootMargin: "0px 0px -10% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} className={cn("reveal", className)} data-visible={visible} style={{ transitionDelay: `${delay}ms` }}>{children}</div>;
}

export async function api<T = unknown>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { ...(init?.json !== undefined ? { "Content-Type": "application/json" } : {}), ...init?.headers },
    body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Request failed (${res.status})`);
  return data as T;
}

/** Reads an NDJSON stream, calling onLine for each parsed object. */
export async function streamNdjson(url: string, body: unknown, onLine: (obj: Record<string, unknown>) => void, signal?: AbortSignal) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
  if (!res.ok || !res.body) {
    const data = await res.json().catch(() => ({}));
    throw new Error((data as { error?: string }).error ?? `Request failed (${res.status})`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx;
    while ((idx = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx + 1);
      if (line) onLine(JSON.parse(line));
    }
  }
  if (buffer.trim()) onLine(JSON.parse(buffer));
}
