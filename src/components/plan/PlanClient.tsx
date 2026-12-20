"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, PaperPlaneRight, ShoppingCartSimple } from "@phosphor-icons/react/dist/ssr";
import type { ActivityEvent, Plan } from "@/lib/types";
import type { PlanDiff } from "@/lib/agents/orchestrator";
import { Button, buttonClass, Input } from "../ui";
import { api, streamNdjson } from "../ui/client";
import { useToast } from "../ui/Toast";
import { AgentActivityPanel } from "./AgentActivityPanel";
import { DiffView } from "./DiffView";

export function SelectPackageButton({ eventId, tier, label, recommended }: { eventId: number; tier: string; label: string; recommended: boolean }) {
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState(false);
  const { show } = useToast();
  const router = useRouter();
  const choose = async () => {
    setBusy(true);
    try {
      const res = await api<{ cartCount: number }>(`/api/events/${eventId}/select-package`, { method: "POST", json: { tier } });
      setAdded(true);
      show(`${label.replace(" (recommended)", "")} package added to cart: ${res.cartCount} items`);
      router.refresh();
    } catch (err) {
      show(err instanceof Error ? err.message : "Could not add the package", "error");
    } finally {
      setBusy(false);
    }
  };
  if (added) return <Link href="/cart" className={buttonClass("plum", "md", "w-full")}><ShoppingCartSimple size={18} /> Review in cart <ArrowRight size={16} /></Link>;
  return <Button onClick={choose} loading={busy} variant={recommended ? "primary" : "secondary"} className="w-full">{busy ? "Adding items" : `Choose ${label.replace(" (recommended)", "").toLowerCase()}`}</Button>;
}

const SUGGESTIONS = ["Make it 250 students", "Add a photographer", "Move it to next Sunday", "Increase budget by 10k", "Make the food Jain", "Remove decoration"];

/** Conversational modification: streams agent activity, then shows what changed against the previous version. */
export function RefineBox({ eventId, onDone, compactActivity }: { eventId: number; onDone?: (plan: Plan) => void; compactActivity?: boolean }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [result, setResult] = useState<{ diff: PlanDiff | null; changes: string[]; version: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const submit = async (instruction: string) => {
    if (instruction.trim().length < 3) { setError("Describe the change, for example \"add 50 guests\"."); return; }
    setBusy(true); setError(null); setResult(null); setEvents([]);
    try {
      await streamNdjson(`/api/events/${eventId}/modify`, { instruction }, (line) => {
        if (line.type === "activity") setEvents((e) => [...e, line.event as ActivityEvent]);
        if (line.type === "error") setError(String(line.message));
        if (line.type === "complete") {
          setResult({ diff: line.diff as PlanDiff | null, changes: line.changes as string[], version: line.version as number });
          onDone?.(line.plan as Plan);
          setText("");
          router.refresh();
        }
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "The change could not be applied.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <form onSubmit={(e) => { e.preventDefault(); submit(text); }} className="flex gap-2">
        <label htmlFor={`refine-${eventId}`} className="sr-only">Change your requirements</label>
        <Input id={`refine-${eventId}`} value={text} onChange={(e) => setText(e.target.value)} placeholder="Change anything: make it 250 students, add a photographer, move to Sunday" disabled={busy} aria-invalid={!!error} />
        <Button type="submit" loading={busy} variant="plum" aria-label="Apply change"><PaperPlaneRight size={18} weight="fill" /><span className="hidden sm:inline">{busy ? "Replanning" : "Apply"}</span></Button>
      </form>
      <div className="flex flex-wrap gap-2">
        {SUGGESTIONS.map((s) => (
          <button key={s} type="button" disabled={busy} onClick={() => submit(s)} className="rounded-full border border-line bg-white px-3 py-1 caption-4 text-plum-800 transition-colors duration-300 ease-expo hover:border-plum-300 hover:bg-plum-50 disabled:opacity-50">{s}</button>
        ))}
      </div>
      {error && <p className="caption-1 text-bad" role="alert">{error}</p>}
      {(busy || (events.length > 0 && !compactActivity)) && <AgentActivityPanel events={events} running={busy} title="Replanning" />}
      {result?.diff && (
        <div className="animate-[rise_500ms_var(--ease-out-expo)_both]">
          <p className="caption-3 mb-2 uppercase tracking-wide text-plum-500">Version {result.version} saved · previous versions kept</p>
          <DiffView diff={result.diff} changes={result.changes} />
        </div>
      )}
    </div>
  );
}
