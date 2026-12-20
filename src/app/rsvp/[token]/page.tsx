import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CalendarBlank, Clock, MapPin } from "@phosphor-icons/react/dist/ssr";
import { Logo } from "@/components/AppShell";
import { RsvpForm } from "@/components/public/RsvpForm";
import { get } from "@/lib/db";
import { formatDateLong, formatTime } from "@/lib/format";
import { getEvent, latestVersion } from "@/lib/repo/events";
import { getGuestByToken } from "@/lib/repo/guests";

export const metadata: Metadata = { title: "You're invited", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function RsvpPage({ params }: { params: Promise<{ token: string }> }) {
  const guest = getGuestByToken((await params).token);
  if (!guest) notFound();
  const ev = getEvent(guest.event_id)!;
  const inv = get<{ headline: string; message: string; host_line: string; dress_code: string | null }>("SELECT * FROM invitations WHERE event_id = ?", ev.id);
  const venue = (() => { const v = latestVersion(ev.id); const t = ev.selected_tier ?? v?.plan.recommendedTier; return v?.plan.packages.find((p) => p.tier === t)?.items.find((i) => i.category === "venue")?.vendorName ?? null; })();
  return (
    <main id="main" className="min-h-dvh bg-plum-900 px-4 py-10">
      <div className="mx-auto max-w-lg">
        <div className="mb-6 flex justify-center"><Logo /></div>
        <div className="overflow-hidden rounded-3xl bg-ivory-50 shadow-2xl">
          <div className="bg-plum-800 px-8 py-10 text-center text-ivory-50">
            <p className="caption-3 uppercase tracking-[0.3em] text-marigold-400">You are invited</p>
            <h1 className="heading-4 mt-3">{inv?.headline ?? ev.title}</h1>
            <p className="body-6 mt-3 text-plum-100">{inv?.message ?? `Please join us for ${ev.title}.`}</p>
          </div>
          <div className="space-y-6 px-8 py-8">
            <p className="title-2 text-plum-950">Dear {guest.name},</p>
            <ul className="space-y-2 body-6 text-plum-900">
              <li className="flex items-center gap-2"><CalendarBlank size={18} className="text-plum-500" /> {formatDateLong(ev.date)}</li>
              <li className="flex items-center gap-2"><Clock size={18} className="text-plum-500" /> {formatTime(ev.start_time)}</li>
              <li className="flex items-center gap-2"><MapPin size={18} className="text-plum-500" /> {venue ? `${venue}, ${ev.city}` : ev.city}</li>
            </ul>
            {inv?.dress_code && <p className="caption-1 text-marigold-700">Dress code: {inv.dress_code}</p>}
            <RsvpForm token={guest.qr_token} initial={{ rsvp: guest.rsvp, plusOnes: guest.plus_ones, dietary: guest.dietary }} />
            <div className="rounded-2xl border border-line bg-white p-4 text-center">
              <p className="title-4 text-plum-950">Your entry pass</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/qr?text=${encodeURIComponent(guest.qr_token)}`} alt={`Entry QR code for ${guest.name}`} className="mx-auto mt-2 size-40" />
              <p className="caption-5 font-mono text-muted">{guest.qr_token}</p>
              <p className="caption-5 mt-1 text-muted">Show this at the entrance for quick check in.</p>
            </div>
            {inv?.host_line && <p className="text-center caption-2 text-muted">{inv.host_line}</p>}
          </div>
        </div>
      </div>
    </main>
  );
}
