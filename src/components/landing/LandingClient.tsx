"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Logo } from "../AppShell";
import { cn } from "../ui";

export function LandingNav({ signedIn }: { signedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const links = [["#how", "How it works"], ["#features", "Features"], ["#faq", "FAQ"]];
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);
  return (
    <>
      <nav className="fixed inset-x-0 top-4 z-50 flex justify-center px-4" aria-label="Main">
        <div className="flex items-center gap-6 rounded-2xl border border-plum-800/40 bg-plum-950/70 px-4 py-2 text-ivory-50 shadow-lg backdrop-blur-md">
          <Link href="/" aria-label="EventPilot AI home"><Logo /></Link>
          <ul className="hidden items-center gap-1 md:flex">{links.map(([h, l]) => <li key={h}><a href={h} className="rounded-lg px-3 py-2 title-4 text-plum-100 transition-colors duration-300 ease-expo hover:text-ivory-50">{l}</a></li>)}</ul>
          <div className="hidden items-center gap-2 md:flex">
            <Link href={signedIn ? "/dashboard" : "/login"} className="rounded-lg px-3 py-2 button-sm text-plum-100 hover:text-ivory-50">{signedIn ? "Dashboard" : "Sign in"}</Link>
            <Link href={signedIn ? "/planner" : "/register"} className="rounded-xl bg-marigold-500 px-3 py-2 button-sm text-plum-950 transition-colors duration-300 ease-expo hover:bg-marigold-400">Plan my event free</Link>
          </div>
          <button onClick={() => setOpen((o) => !o)} className="relative flex size-10 items-center justify-center md:hidden" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open}>
            <span className={cn("absolute h-0.5 w-5 rounded bg-current transition-transform duration-500 ease-expo", open ? "rotate-45" : "-translate-y-1.5")} />
            <span className={cn("absolute h-0.5 w-5 rounded bg-current transition-opacity duration-300 ease-expo", open ? "opacity-0" : "")} />
            <span className={cn("absolute h-0.5 w-5 rounded bg-current transition-transform duration-500 ease-expo", open ? "-rotate-45" : "translate-y-1.5")} />
          </button>
        </div>
      </nav>
      {open && (
        <div className="fixed inset-0 z-40 flex flex-col bg-plum-950/95 px-6 pt-28 backdrop-blur-xl md:hidden animate-[fade_300ms_var(--ease-out-expo)_both]">
          {[...links, [signedIn ? "/dashboard" : "/login", signedIn ? "Dashboard" : "Sign in"]].map(([h, l], i) => (
            <a key={h} href={h} onClick={() => setOpen(false)} className="border-b border-plum-800 py-4 heading-6 text-ivory-50 animate-[rise_500ms_var(--ease-out-expo)_both]" style={{ animationDelay: `${Math.min(i * 60, 400)}ms` }}>{l}</a>
          ))}
          <Link href={signedIn ? "/planner" : "/register"} className="mt-8 rounded-xl bg-marigold-500 px-3 py-3 text-center button-md text-plum-950 animate-[rise_500ms_var(--ease-out-expo)_both]" style={{ animationDelay: "300ms" }}>Plan my event free</Link>
        </div>
      )}
    </>
  );
}

/** Words move from muted to full colour one at a time as they cross a trigger line (rAF throttled scroll). */
export function TaglineReveal({ lines }: { lines: string[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const words = lines.flatMap((l, li) => l.split(" ").map((w, wi) => ({ w, key: `${li}-${wi}`, br: wi === l.split(" ").length - 1 && li < lines.length - 1 })));
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setActive(words.length); return; }
    let frame = 0;
    const update = () => {
      frame = 0;
      const el = ref.current;
      if (!el) return;
      const spans = el.querySelectorAll<HTMLSpanElement>("[data-word]");
      const trigger = window.innerHeight * 0.65;
      let n = 0;
      spans.forEach((s) => { if (s.getBoundingClientRect().top < trigger) n++; });
      setActive((prev) => Math.max(prev, n)); // each word reveals once
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); if (frame) cancelAnimationFrame(frame); };
  }, [words.length]);
  return (
    <div ref={ref} className="mx-auto max-w-[680px] text-center heading-2">
      {words.map((x, i) => (
        <span key={x.key}>
          <span data-word className={cn("transition-colors duration-500 ease-expo", i < active ? "text-plum-950" : "text-plum-950/30")}>{x.w}</span>
          {x.br ? <br /> : " "}
        </span>
      ))}
    </div>
  );
}
