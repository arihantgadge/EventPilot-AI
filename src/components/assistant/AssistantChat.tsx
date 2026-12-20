"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Brain, PaperPlaneRight, Trash, Wrench } from "@phosphor-icons/react/dist/ssr";
import type { Language } from "@/lib/types";
import { Badge, Button, Card, cn, Select, Skeleton, Textarea } from "../ui";
import { api } from "../ui/client";
import { useToast } from "../ui/Toast";

interface ToolTrace { name: string; input: unknown; ok: boolean; summary: string }
interface Msg { role: "user" | "assistant"; content: string; meta?: { toolCalls?: ToolTrace[]; links?: { href: string; label: string }[]; source?: string } | null }

const PROMPTS: Record<Language, string[]> = {
  en: ["What's my budget status?", "Show cheaper catering options", "Add 30 more guests", "Any schedule conflicts?", "Who owes whom?", "Run a monitoring check"],
  hi: ["मेरा बजट कितना बचा है?", "सस्ते कैटरिंग विकल्प दिखाओ", "30 मेहमान और जोड़ो", "क्या कोई टकराव है?"],
  mr: ["माझे बजेट किती शिल्लक आहे?", "स्वस्त केटरिंग पर्याय दाखवा", "30 पाहुणे वाढवा", "वेळापत्रकात अडचण आहे का?"],
};

export function AssistantChat({ events, initialEventId, aiMode }: { events: { id: number; title: string }[]; initialEventId: number | null; aiMode: "claude" | "demo" }) {
  const [eventId, setEventId] = useState<number | null>(initialEventId);
  const [lang, setLang] = useState<Language>("en");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const { show } = useToast();

  useEffect(() => {
    setLoading(true);
    api<{ messages: Msg[] }>(`/api/assistant${eventId ? `?eventId=${eventId}` : ""}`).then((r) => setMessages(r.messages)).catch(() => setMessages([])).finally(() => setLoading(false));
  }, [eventId]);
  useEffect(() => endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }), [messages.length, busy]);

  const send = async (message: string) => {
    if (!message.trim() || busy) return;
    setMessages((m) => [...m, { role: "user", content: message }]);
    setText(""); setBusy(true);
    try {
      const res = await api<{ reply: string; toolCalls: ToolTrace[]; links: { href: string; label: string }[]; source: string }>("/api/assistant", { method: "POST", json: { message, eventId, language: lang } });
      setMessages((m) => [...m, { role: "assistant", content: res.reply, meta: { toolCalls: res.toolCalls, links: res.links, source: res.source } }]);
    } catch (err) {
      setMessages((m) => [...m, { role: "assistant", content: err instanceof Error ? err.message : "Something went wrong. Try again." }]);
    } finally { setBusy(false); }
  };

  return (
    <Card className="flex h-[calc(100dvh-12rem)] min-h-[520px] flex-col overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
        <Select aria-label="Event context" value={eventId ?? ""} onChange={(e) => setEventId(Number(e.target.value) || null)} className="w-auto min-w-48 flex-1 sm:flex-none">
          <option value="">No event (general)</option>
          {events.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
        </Select>
        <Select aria-label="Reply language" value={lang} onChange={(e) => setLang(e.target.value as Language)} className="w-32"><option value="en">English</option><option value="hi">हिंदी</option><option value="mr">मराठी</option></Select>
        <Badge tone={aiMode === "claude" ? "plum" : "marigold"}>{aiMode === "claude" ? "Claude with tools" : "Demonstration assistant"}</Badge>
        <div className="flex-1" />
        <Button size="sm" variant="ghost" onClick={async () => { await api(`/api/assistant${eventId ? `?eventId=${eventId}` : ""}`, { method: "DELETE" }); setMessages([]); show("Conversation cleared"); }}><Trash size={16} /> Clear</Button>
      </div>
      <div className="scrollbar-thin flex-1 space-y-4 overflow-y-auto px-4 py-6" aria-live="polite">
        {loading ? <div className="space-y-3"><Skeleton className="h-16 w-2/3" /><Skeleton className="ml-auto h-10 w-1/2" /></div> : messages.length === 0 ? (
          <div className="mx-auto max-w-lg py-8 text-center">
            <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-plum-800 text-marigold-400"><Brain size={24} weight="fill" /></span>
            <h2 className="heading-6 mt-4 text-plum-950">Ask anything about your events</h2>
            <p className="body-6 mt-2 text-muted">The assistant uses the same tools as the agents: vendor search, budgets, schedules, guest lists, expenses and requirement changes. Every change is saved as a new version.</p>
          </div>
        ) : messages.map((m, i) => (
          <div key={i} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
            <div className={cn("max-w-[85%] rounded-2xl px-4 py-3", m.role === "user" ? "bg-plum-800 text-ivory-50" : "border border-line bg-white text-plum-950")}>
              <p className="body-6 whitespace-pre-line">{m.content}</p>
              {m.meta?.toolCalls && m.meta.toolCalls.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">{m.meta.toolCalls.map((t, j) => <span key={j} className={cn("inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-xs", t.ok ? "bg-plum-50 text-plum-700" : "bg-bad-bg text-bad")} title={JSON.stringify(t.input)}><Wrench size={12} /> {t.name} · {t.summary}</span>)}</div>
              )}
              {m.meta?.links && m.meta.links.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">{m.meta.links.map((l) => <Link key={l.href} href={l.href} className="inline-flex items-center gap-1 caption-4 text-plum-700 underline">{l.label} <ArrowRight size={12} /></Link>)}</div>
              )}
            </div>
          </div>
        ))}
        {busy && <div className="flex"><div className="rounded-2xl border border-line bg-white px-4 py-3"><span className="flex gap-1" aria-label="Assistant is working">{[0, 1, 2].map((d) => <span key={d} className="size-2 animate-bounce rounded-full bg-plum-400" style={{ animationDelay: `${d * 120}ms` }} />)}</span></div></div>}
        <div ref={endRef} />
      </div>
      <div className="border-t border-line p-4">
        <div className="scrollbar-thin mb-2 flex gap-2 overflow-x-auto pb-1">{PROMPTS[lang].map((p) => <button key={p} onClick={() => send(p)} disabled={busy} className="shrink-0 rounded-full border border-line bg-white px-3 py-1 caption-4 text-plum-800 hover:bg-plum-50 disabled:opacity-50">{p}</button>)}</div>
        <form onSubmit={(e) => { e.preventDefault(); send(text); }} className="flex items-end gap-2">
          <label htmlFor="chat-input" className="sr-only">Message</label>
          <Textarea id="chat-input" rows={1} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(text); } }} placeholder={eventId ? "Ask or change something about this event" : "Ask about your events or plan a new one"} className="min-h-11" />
          <Button type="submit" variant="plum" loading={busy} aria-label="Send"><PaperPlaneRight size={18} weight="fill" /></Button>
        </form>
      </div>
    </Card>
  );
}
