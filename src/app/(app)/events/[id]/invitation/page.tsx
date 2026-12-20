import { notFound } from "next/navigation";
import { InvitationStudio, type InviteData } from "@/components/events/InvitationStudio";
import { requireUser } from "@/lib/auth";
import { templateInvitation } from "@/lib/ai/narrate";
import { get } from "@/lib/db";
import { eventRequirements, getEventForUser } from "@/lib/repo/events";
import { eventOverview } from "@/lib/repo/overview";

export default async function InvitationPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("organizer");
  const id = Number((await params).id);
  let ev;
  try { ev = getEventForUser(id, user); } catch { notFound(); }
  const saved = get<{ template: InviteData["template"]; headline: string; message: string; host_line: string; dress_code: string | null }>("SELECT * FROM invitations WHERE event_id = ?", id);
  const o = eventOverview(ev);
  const venue = o.pkg?.items.find((i) => i.category === "venue")?.vendorName ?? null;
  const fallback = templateInvitation(eventRequirements(ev), user.name, o.plan?.theme?.name ?? null);
  const initial: InviteData = saved
    ? { template: saved.template, headline: saved.headline, message: saved.message, hostLine: saved.host_line, dressCode: saved.dress_code ?? "" }
    : { template: "marigold", headline: fallback.headline, message: fallback.message, hostLine: fallback.hostLine, dressCode: fallback.dressCode };
  return <InvitationStudio eventId={id} initial={initial} event={{ title: ev.title, date: ev.date, startTime: ev.start_time, city: ev.city, venue }} />;
}
