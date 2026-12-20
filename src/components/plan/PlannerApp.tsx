"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Lightning, Sparkle, Translate } from "@phosphor-icons/react/dist/ssr";
import type { ActivityEvent, EventRequirements, Language, Plan } from "@/lib/types";
import { t } from "@/lib/ai/i18n";
import { Badge, Button, Card, CardHeader, cn, LinkButton, Skeleton, Textarea } from "../ui";
import { streamNdjson, Tabs } from "../ui/client";
import { AgentActivityPanel } from "./AgentActivityPanel";
import { RefineBox } from "./PlanClient";
import { MonitoringList, NegotiationList, OptionList, PackageCard, RequirementsSummary, ScheduleView, ThemeCard } from "./PlanSections";

const EXAMPLES: { label: string; text: string }[] = [
  { label: "Farewell in Pune", text: "Organize a farewell party for 200 students in Pune within ₹50,000 next Saturday, including vegetarian catering, decoration, a venue, lighting and a sound system." },
  { label: "हिंदी में", text: "अगले शनिवार पुणे में 120 लोगों के लिए जन्मदिन पार्टी, बजट 60 हजार, शाकाहारी खाना, सजावट, हॉल और फोटो चाहिए" },
  { label: "मराठीत", text: "पुढच्या रविवारी पुण्यात 80 पाहुण्यांसाठी साखरपुडा, बजेट 1.2 लाख, जैन जेवण, सजावट, हॉल आणि लाइट" },
  { label: "Corporate offsite", text: "Corporate team dinner for 150 employees in Bengaluru on 12 March, budget 2.5 lakh, veg food, venue, decoration, sound and a projector" },
  { label: "Mumbai birthday", text: "Birthday party for 90 guests in Mumbai next Friday at 7 pm, budget 80k, veg and non veg food, venue, decor, sound and photographer" },
];

interface Initial { eventId: number; plan: Plan; activity: ActivityEvent[]; prompt: string | null }

export function PlannerApp({ initial, aiMode }: { initial: Initial | null; aiMode: "claude" | "demo" }) {
  const router = useRouter();
  const [lang, setLang] = useState<Language>("en");
  const [prompt, setPrompt] = useState(initial?.prompt ?? "");
  const [phase, setPhase] = useState<"idle" | "running" | "done" | "error">(initial ? "done" : "idle");
  const [events, setEvents] = useState<ActivityEvent[]>(initial?.activity ?? []);
  const [requirements, setRequirements] = useState<EventRequirements | null>(initial?.plan.requirements ?? null);
  const [assumptions, setAssumptions] = useState<string[]>([]);
  const [source, setSource] = useState<string | null>(null);
  const [eventId, setEventId] = useState<number | null>(initial?.eventId ?? null);
  const [plan, setPlan] = useState<Plan | null>(initial?.plan ?? null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState("packages");

  const run = async () => {
    if (prompt.trim().length < 10) { setError("Describe the event in a sentence or two: who, how many, where, when and the budget."); return; }
    setPhase("running"); setError(null); setEvents([]); setPlan(null); setRequirements(null); setAssumptions([]); setEventId(null);
    try {
      await streamNdjson("/api/planner", { prompt }, (line) => {
        switch (line.type) {
          case "requirements":
            setRequirements(line.requirements as EventRequirements);
            setAssumptions((line.assumptions as string[]) ?? []);
            setSource(String(line.source));
            break;
          case "activity":
            setEvents((e) => [...e, line.event as ActivityEvent]);
            break;
          case "complete":
            setPlan(line.plan as Plan);
            setEventId(line.eventId as number);
            setPhase("done");
            router.replace(`/planner?event=${line.eventId}`, { scroll: false });
            router.refresh();
            break;
          case "error":
            setError(String(line.message));
            setPhase("error");
            break;
        }
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Planning failed. Check your connection and try again.");
      setPhase("error");
    }
  };

  const rec = plan?.packages.find((p) => p.tier === plan.recommendedTier);

  return (
    <div className="space-y-8">
      <section className="rounded-3xl bg-plum-900 px-6 py-8 text-ivory-50 md:px-10 md:py-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Badge tone="marigold"><Sparkle size={12} weight="fill" /> AI event planner</Badge>
          <div className="flex items-center gap-2">
            <Translate size={16} className="text-plum-300" aria-hidden="true" />
            <div role="radiogroup" aria-label="Interface language" className="flex rounded-lg bg-plum-800 p-0.5">
              {(["en", "hi", "mr"] as Language[]).map((l) => (
                <button key={l} role="radio" aria-checked={lang === l} onClick={() => setLang(l)} className={cn("rounded-md px-2 py-1 caption-3 transition-colors duration-300 ease-expo", lang === l ? "bg-marigold-500 text-plum-950" : "text-plum-200 hover:text-ivory-50")}>{l === "en" ? "EN" : l === "hi" ? "हिंदी" : "मराठी"}</button>
              ))}
            </div>
          </div>
        </div>
        <h1 className="heading-4 mt-6 max-w-[680px]">{t(lang, "planner.title")}</h1>
        <p className="body-6 mt-2 max-w-[680px] text-plum-200">Mention the occasion, guest count, city, date, budget and services. Write in English, Hindi or Marathi. Anything you leave out is assumed and shown to you.</p>
        <form onSubmit={(e) => { e.preventDefault(); run(); }} className="mt-6">
          <label htmlFor="planner-prompt" className="sr-only">Event description</label>
          <Textarea id="planner-prompt" value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={3} className="border-plum-700 bg-plum-950/60 text-ivory-50 placeholder:text-plum-400 focus:border-marigold-500 focus:ring-marigold-500/30" placeholder="Organize a farewell party for 200 students in Pune within ₹50,000 next Saturday…" aria-invalid={!!error && phase !== "running"} disabled={phase === "running"} />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {EXAMPLES.map((ex) => (
                <button key={ex.label} type="button" onClick={() => setPrompt(ex.text)} disabled={phase === "running"} className="rounded-full border border-plum-700 px-3 py-1 caption-4 text-plum-200 transition-colors duration-300 ease-expo hover:border-marigold-500 hover:text-ivory-50 disabled:opacity-50">{ex.label}</button>
              ))}
            </div>
            <Button type="submit" size="lg" loading={phase === "running"}>
              <Lightning size={20} weight="fill" /> {phase === "running" ? "Agents are planning" : t(lang, "planner.cta")}
            </Button>
          </div>
          {error && <p className="caption-1 mt-3 rounded-lg bg-bad-bg px-3 py-2 text-bad" role="alert">{error}</p>}
          {aiMode === "demo" && <p className="caption-5 mt-3 text-plum-300">Demonstration mode: requests are understood by the built in multilingual parser. Every agent still calculates from live marketplace data.</p>}
        </form>
      </section>

      {phase !== "idle" && (
        <div className="grid gap-6 xl:grid-cols-5">
          <div className="space-y-6 xl:col-span-3">
            <Card className="p-6">
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 className="heading-6 text-plum-950">Understood requirements</h2>
                {source && <Badge tone={source === "claude" ? "plum" : "neutral"}>{source === "claude" ? "Extracted by Claude" : source === "edited" ? "Edited" : "Extracted by built in parser"}</Badge>}
              </div>
              {requirements ? <RequirementsSummary req={requirements} assumptions={assumptions} /> : <div className="space-y-3"><Skeleton className="h-6 w-1/3" /><Skeleton className="h-16 w-full" /><Skeleton className="h-8 w-2/3" /></div>}
            </Card>
            {plan && eventId ? (
              <>
                <Card className="p-6">
                  <h2 className="heading-6 text-plum-950">Orchestrator summary</h2>
                  <p className="body-6 mt-2 whitespace-pre-line text-plum-900">{plan.summary}</p>
                  {!plan.feasibility.feasible && (
                    <ul className="mt-3 space-y-1 rounded-xl bg-bad-bg px-4 py-3">{plan.feasibility.suggestions.map((s) => <li key={s} className="caption-2 text-bad">{s}</li>)}</ul>
                  )}
                  <div className="mt-4 flex flex-wrap gap-2">
                    <LinkButton href={`/events/${eventId}`} variant="plum" size="sm">Open event workspace <ArrowRight size={14} /></LinkButton>
                    <LinkButton href={`/events/${eventId}/budget`} variant="secondary" size="sm">Budget analytics</LinkButton>
                    <LinkButton href={`/events/${eventId}/guests`} variant="secondary" size="sm">Add guests</LinkButton>
                  </div>
                </Card>
                <Card className="p-6">
                  <h2 className="heading-6 mb-3 text-plum-950">Refine by conversation</h2>
                  <RefineBox eventId={eventId} onDone={(p) => { setPlan(p); setRequirements(p.requirements); }} />
                </Card>
              </>
            ) : phase === "running" ? (
              <Card className="space-y-3 p-6"><Skeleton className="h-6 w-1/2" /><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-5/6" /></Card>
            ) : null}
          </div>
          <div className="xl:col-span-2">
            <div className="xl:sticky xl:top-24"><AgentActivityPanel events={events} running={phase === "running"} /></div>
          </div>
        </div>
      )}

      {plan && eventId && (
        <section className="space-y-6" aria-label="Generated plan">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="heading-5 text-plum-950">Your event packages</h2>
            <Tabs initial={tab} onChange={setTab} tabs={[{ id: "packages", label: "Packages" }, { id: "options", label: "All options" }, { id: "timeline", label: "Timeline" }, { id: "negotiation", label: "Negotiation" }, { id: "monitoring", label: "Monitoring" }]} />
          </div>
          {tab === "packages" && (
            <div className="grid gap-6 lg:grid-cols-3">
              {plan.packages.map((p) => <PackageCard key={p.tier} pkg={p} budget={plan.requirements.budget} recommended={p.tier === plan.recommendedTier} eventId={eventId} />)}
              {plan.packages.length === 0 && <p className="body-6 text-bad">No package could be built. {plan.feasibility.suggestions.join(" ")}</p>}
            </div>
          )}
          {tab === "options" && <Card className="p-6"><OptionList plan={plan} /></Card>}
          {tab === "timeline" && <Card className="p-6"><ScheduleView tasks={plan.schedule.tasks} conflicts={plan.schedule.conflicts} /></Card>}
          {tab === "negotiation" && <Card className="p-6"><NegotiationList items={plan.negotiation} eventId={eventId} /></Card>}
          {tab === "monitoring" && (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="p-6"><CardHeader title="Preflight checks" className="px-0 pt-0" /><div className="mt-4"><MonitoringList checks={plan.monitoring} backups={plan.contingencyPlans} /></div></Card>
              {plan.theme && <Card className="p-6"><CardHeader title="Decoration theme" className="px-0 pt-0" /><div className="mt-4"><ThemeCard theme={plan.theme} /></div></Card>}
            </div>
          )}
          {rec && (
            <p className="caption-2 text-muted">
              Budget redistribution: {plan.redistribution.map((r) => `${r.category} ${r.delta >= 0 ? "+" : "−"}₹${Math.abs(r.delta).toLocaleString("en-IN")}`).join(", ")} against the initial allocation. <Link href={`/events/${eventId}/budget`} className="text-plum-700 underline">See budget analytics</Link>
            </p>
          )}
        </section>
      )}
    </div>
  );
}
