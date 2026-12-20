"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Camera, CheckCircle, Printer, QrCode, StopCircle, WarningCircle } from "@phosphor-icons/react/dist/ssr";
import type { Guest } from "@/lib/repo/guests";
import { Badge, Button, Card, cn, Input, Progress } from "../ui";
import { api } from "../ui/client";

interface Stats { total: number; yes: number; headcount: number; checkedIn: number; checkedInHeadcount: number }
type Detector = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };

export function AttendanceDesk({ eventId, guests, stats: initialStats, origin }: { eventId: number; guests: Guest[]; stats: Stats; origin: string }) {
  const router = useRouter();
  const [stats, setStats] = useState(initialStats);
  const [code, setCode] = useState("");
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [scanning, setScanning] = useState(false);
  const [supported, setSupported] = useState<boolean | null>(null);
  const [tab, setTab] = useState<"desk" | "passes">("desk");
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const busyRef = useRef(false);

  useEffect(() => setSupported(typeof window !== "undefined" && "BarcodeDetector" in window && !!navigator.mediaDevices), []);
  useEffect(() => () => streamRef.current?.getTracks().forEach((t) => t.stop()), []);

  const checkIn = async (token: string) => {
    if (busyRef.current || token.trim().length < 4) return;
    busyRef.current = true;
    try {
      const res = await api<{ guest: Guest; already: boolean; stats: Stats }>(`/api/events/${eventId}/checkin`, { method: "POST", json: { token } });
      setStats(res.stats);
      setResult({ ok: !res.already, text: res.already ? `${res.guest.name} was already checked in.` : `Welcome, ${res.guest.name}${res.guest.plus_ones ? ` (+${res.guest.plus_ones})` : ""}. Checked in.` });
      setCode("");
      router.refresh();
    } catch (err) {
      setResult({ ok: false, text: err instanceof Error ? err.message : "Check in failed" });
    } finally {
      setTimeout(() => { busyRef.current = false; }, 1500);
    }
  };

  const startScan = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      streamRef.current = stream;
      setScanning(true);
      const video = videoRef.current!;
      video.srcObject = stream;
      await video.play();
      const detector = new (window as unknown as { BarcodeDetector: new (o: { formats: string[] }) => Detector }).BarcodeDetector({ formats: ["qr_code"] });
      const loop = async () => {
        if (!streamRef.current) return;
        try {
          const codes = await detector.detect(video);
          if (codes[0]) await checkIn(codes[0].rawValue);
        } catch { /* frame not ready */ }
        requestAnimationFrame(loop);
      };
      loop();
    } catch {
      setResult({ ok: false, text: "Camera access was blocked. Allow camera access or type the pass code below." });
    }
  };
  const stopScan = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setScanning(false);
  };

  const recent = guests.filter((g) => g.checked_in_at).sort((a, b) => (b.checked_in_at ?? "").localeCompare(a.checked_in_at ?? "")).slice(0, 8);

  return (
    <div className="space-y-6">
      <div className="flex gap-2 print:hidden">
        <Button variant={tab === "desk" ? "plum" : "secondary"} size="sm" onClick={() => setTab("desk")}><QrCode size={16} /> Check in desk</Button>
        <Button variant={tab === "passes" ? "plum" : "secondary"} size="sm" onClick={() => setTab("passes")}><Printer size={16} /> Guest passes</Button>
      </div>
      {tab === "desk" ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          <Card className="space-y-4 p-6 lg:col-span-3">
            <h2 className="heading-6 text-plum-950">Scan a pass</h2>
            <div className="relative aspect-video overflow-hidden rounded-xl bg-plum-950">
              <video ref={videoRef} className={cn("h-full w-full object-cover", !scanning && "hidden")} muted playsInline />
              {!scanning && <div className="flex h-full flex-col items-center justify-center gap-2 text-plum-200"><QrCode size={48} /><p className="caption-2">{supported === false ? "Camera scanning needs Chrome or Edge. Type the code instead." : "Start the camera to scan guest QR passes."}</p></div>}
              {scanning && <div className="pointer-events-none absolute inset-1/4 rounded-2xl border-4 border-marigold-500" />}
            </div>
            <div className="flex flex-wrap gap-2">
              {scanning ? <Button variant="secondary" onClick={stopScan}><StopCircle size={18} /> Stop camera</Button> : <Button variant="plum" onClick={startScan} disabled={!supported}><Camera size={18} /> Start camera</Button>}
            </div>
            <form onSubmit={(e) => { e.preventDefault(); checkIn(code); }} className="flex gap-2">
              <label htmlFor="pass" className="sr-only">Pass code</label>
              <Input id="pass" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Type pass code, e.g. EP-1A2B3C4D5E" />
              <Button type="submit">Check in</Button>
            </form>
            {result && (
              <p className={cn("flex items-center gap-2 rounded-xl px-4 py-3 body-5", result.ok ? "bg-good-bg text-good" : "bg-warn-bg text-warn")} role="status">
                {result.ok ? <CheckCircle size={20} weight="fill" /> : <WarningCircle size={20} weight="fill" />} {result.text}
              </p>
            )}
          </Card>
          <Card className="p-6 lg:col-span-2">
            <h2 className="heading-6 text-plum-950">Live attendance</h2>
            <p className="heading-3 mt-4 tabular text-plum-950">{stats.checkedIn}<span className="heading-6 text-muted"> / {stats.total}</span></p>
            <p className="caption-2 text-muted">guests checked in · {stats.checkedInHeadcount} people including plus ones</p>
            <div className="mt-3"><Progress value={stats.checkedIn} max={Math.max(stats.total, 1)} tone="marigold" label="Checked in" /></div>
            <p className="caption-2 mt-2 text-muted">{stats.headcount} expected from RSVPs</p>
            <h3 className="title-4 mt-6 text-plum-950">Recent arrivals</h3>
            <ul className="mt-2 space-y-1">{recent.length === 0 ? <li className="caption-2 text-muted">No one has checked in yet.</li> : recent.map((g) => <li key={g.id} className="flex justify-between caption-2"><span>{g.name}</span><span className="text-muted">{g.group_name}</span></li>)}</ul>
          </Card>
        </div>
      ) : (
        <div>
          <div className="mb-4 flex items-center justify-between print:hidden">
            <p className="body-6 text-muted">Each pass encodes the guest's personal RSVP link. Print or forward individually.</p>
            <Button variant="secondary" onClick={() => window.print()}><Printer size={16} /> Print passes</Button>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {guests.map((g) => (
              <div key={g.id} className="break-inside-avoid rounded-2xl border border-line bg-white p-4 text-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/qr?text=${encodeURIComponent(`${origin}/rsvp/${g.qr_token}`)}`} alt={`QR pass for ${g.name}`} className="mx-auto size-32" loading="lazy" />
                <p className="title-4 mt-2 text-plum-950">{g.name}</p>
                <p className="caption-5 font-mono text-muted">{g.qr_token}</p>
                <div className="mt-1">{g.checked_in_at ? <Badge tone="good">Checked in</Badge> : <Badge>{g.group_name}</Badge>}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
