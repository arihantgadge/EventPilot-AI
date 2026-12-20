"use client";

import { useRef, useState } from "react";
import { DownloadSimple, FloppyDisk, Sparkle } from "@phosphor-icons/react/dist/ssr";
import { formatDateLong, formatTime } from "@/lib/format";
import { Badge, Button, Card, cn, Field, Input, Select, Textarea } from "../ui";
import { api } from "../ui/client";
import { useToast } from "../ui/Toast";

type Template = "marigold" | "plum" | "ivory";
const THEMES: Record<Template, { bg: string; fg: string; accent: string; sub: string; label: string }> = {
  marigold: { bg: "#2a1638", fg: "#fbf7ef", accent: "#f2a516", sub: "#d8c6e2", label: "Marigold night" },
  plum: { bg: "#f8f3fa", fg: "#2a1638", accent: "#7d4e96", sub: "#675d6d", label: "Soft plum" },
  ivory: { bg: "#fbf7ef", fg: "#1f1724", accent: "#c98300", sub: "#675d6d", label: "Ivory classic" },
};

function wrap(text: string, max: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    if ((line + " " + w).trim().length > max) { if (line) lines.push(line); line = w; } else line = `${line} ${w}`.trim();
  }
  if (line) lines.push(line);
  return lines;
}

export interface InviteData { template: Template; headline: string; message: string; hostLine: string; dressCode: string }

export function InvitationStudio({ eventId, initial, event }: { eventId: number; initial: InviteData; event: { title: string; date: string; startTime: string; city: string; venue: string | null } }) {
  const [d, setD] = useState<InviteData>(initial);
  const [tone, setTone] = useState("warm");
  const [busy, setBusy] = useState<"gen" | "save" | null>(null);
  const [source, setSource] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const { show } = useToast();
  const th = THEMES[d.template];

  const generate = async () => {
    setBusy("gen");
    try {
      const res = await api<{ headline: string; message: string; hostLine: string; dressCode: string; source: string }>(`/api/events/${eventId}/invitation`, { method: "POST", json: { action: "generate", tone, host: d.hostLine.replace(/^Hosted by\s*/i, "") || "The organising team" } });
      setD((x) => ({ ...x, headline: res.headline, message: res.message, hostLine: res.hostLine, dressCode: res.dressCode }));
      setSource(res.source);
      show(res.source === "claude" ? "Claude wrote new invitation copy" : "Template copy generated (demonstration mode)");
    } catch (err) { show(err instanceof Error ? err.message : "Generation failed", "error"); }
    finally { setBusy(null); }
  };
  const save = async () => {
    setBusy("save");
    try { await api(`/api/events/${eventId}/invitation`, { method: "POST", json: { action: "save", ...d } }); show("Invitation saved. Guests see it on their RSVP page."); }
    catch (err) { show(err instanceof Error ? err.message : "Save failed", "error"); }
    finally { setBusy(null); }
  };
  const download = (kind: "svg" | "png") => {
    const svg = svgRef.current;
    if (!svg) return;
    const xml = new XMLSerializer().serializeToString(svg);
    const name = `${event.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-invitation`;
    if (kind === "svg") {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([xml], { type: "image/svg+xml" }));
      a.download = `${name}.svg`; a.click();
      return;
    }
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas"); c.width = 1200; c.height = 1600;
      c.getContext("2d")!.drawImage(img, 0, 0, 1200, 1600);
      c.toBlob((b) => { if (!b) return; const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = `${name}.png`; a.click(); }, "image/png");
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
  };

  const msgLines = wrap(d.message, 38).slice(0, 6);
  const headLines = wrap(d.headline, 22).slice(0, 2);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <Card className="space-y-4 p-6">
        <div className="flex items-center justify-between"><h2 className="heading-6 text-plum-950">Design</h2>{source && <Badge tone={source === "claude" ? "plum" : "neutral"}>{source === "claude" ? "Written by Claude" : "Template copy"}</Badge>}</div>
        <div role="radiogroup" aria-label="Template" className="grid grid-cols-3 gap-2">
          {(Object.keys(THEMES) as Template[]).map((t) => (
            <button key={t} role="radio" aria-checked={d.template === t} onClick={() => setD({ ...d, template: t })} className={cn("rounded-xl border p-2 text-left transition-colors duration-300 ease-expo", d.template === t ? "border-plum-600 ring-2 ring-plum-200" : "border-line hover:bg-ivory-200")}>
              <span className="mb-2 block h-10 rounded-lg" style={{ backgroundColor: THEMES[t].bg, boxShadow: `inset 0 -6px 0 ${THEMES[t].accent}` }} />
              <span className="caption-4 text-plum-900">{THEMES[t].label}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Tone" htmlFor="tone" className="w-40"><Select id="tone" value={tone} onChange={(e) => setTone(e.target.value)}><option value="warm">Warm</option><option value="formal">Formal</option><option value="playful">Playful</option><option value="nostalgic">Nostalgic</option></Select></Field>
          <Button variant="plum" onClick={generate} loading={busy === "gen"}><Sparkle size={16} weight="fill" /> Write copy with AI</Button>
        </div>
        <Field label="Headline" htmlFor="headline"><Input id="headline" maxLength={80} value={d.headline} onChange={(e) => setD({ ...d, headline: e.target.value })} /></Field>
        <Field label="Message" htmlFor="message" hint={`${d.message.length}/400`}><Textarea id="message" maxLength={400} rows={4} value={d.message} onChange={(e) => setD({ ...d, message: e.target.value })} /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Host line" htmlFor="host"><Input id="host" maxLength={100} value={d.hostLine} onChange={(e) => setD({ ...d, hostLine: e.target.value })} /></Field>
          <Field label="Dress code" htmlFor="dress"><Input id="dress" maxLength={60} value={d.dressCode} onChange={(e) => setD({ ...d, dressCode: e.target.value })} /></Field>
        </div>
        <div className="flex flex-wrap gap-2 pt-2">
          <Button onClick={save} loading={busy === "save"}><FloppyDisk size={16} /> Save invitation</Button>
          <Button variant="secondary" onClick={() => download("png")}><DownloadSimple size={16} /> PNG</Button>
          <Button variant="secondary" onClick={() => download("svg")}><DownloadSimple size={16} /> SVG</Button>
        </div>
      </Card>
      <div className="flex justify-center">
        <svg ref={svgRef} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 800" className="w-full max-w-md rounded-2xl shadow-2xl" role="img" aria-label={`Invitation preview: ${d.headline}`}>
          <rect width="600" height="800" fill={th.bg} />
          <rect x="24" y="24" width="552" height="752" rx="20" fill="none" stroke={th.accent} strokeWidth="2" />
          <g fill={th.accent}>{Array.from({ length: 9 }).map((_, i) => <circle key={i} cx={60 + i * 60} cy="70" r={i % 2 ? 5 : 8} />)}</g>
          <text x="300" y="150" textAnchor="middle" fill={th.accent} fontFamily="Manrope, sans-serif" fontSize="18" fontWeight="600" letterSpacing="4">YOU ARE INVITED</text>
          {headLines.map((l, i) => <text key={i} x="300" y={220 + i * 54} textAnchor="middle" fill={th.fg} fontFamily="Manrope, sans-serif" fontSize="44" fontWeight="600">{l}</text>)}
          <line x1="250" x2="350" y1={260 + headLines.length * 40} y2={260 + headLines.length * 40} stroke={th.accent} strokeWidth="3" />
          {msgLines.map((l, i) => <text key={i} x="300" y={340 + headLines.length * 20 + i * 30} textAnchor="middle" fill={th.sub} fontFamily="Manrope, sans-serif" fontSize="20">{l}</text>)}
          <text x="300" y="590" textAnchor="middle" fill={th.fg} fontFamily="Manrope, sans-serif" fontSize="22" fontWeight="600">{formatDateLong(event.date)}</text>
          <text x="300" y="622" textAnchor="middle" fill={th.fg} fontFamily="Manrope, sans-serif" fontSize="20">{formatTime(event.startTime)} · {event.venue ?? event.city}</text>
          {d.dressCode && <text x="300" y="664" textAnchor="middle" fill={th.accent} fontFamily="Manrope, sans-serif" fontSize="16" fontWeight="600">Dress code: {d.dressCode}</text>}
          <text x="300" y="730" textAnchor="middle" fill={th.sub} fontFamily="Manrope, sans-serif" fontSize="16">{d.hostLine}</text>
        </svg>
      </div>
    </div>
  );
}
