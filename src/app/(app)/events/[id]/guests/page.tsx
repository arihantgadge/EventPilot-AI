import { notFound } from "next/navigation";
import { GuestManager } from "@/components/events/GuestManager";
import { Stat } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getEventForUser, latestVersion } from "@/lib/repo/events";
import { guestStats, listGuests } from "@/lib/repo/guests";

export default async function GuestsPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("organizer");
  const id = Number((await params).id);
  let ev;
  try { ev = getEventForUser(id, user); } catch { notFound(); }
  const guests = listGuests(id);
  const s = guestStats(guests);
  const plates = latestVersion(id)?.plan.requirements.guestCount ?? ev.guest_count;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Invited" value={s.total} hint={`${s.invited} invitations sent`} />
        <Stat label="Confirmed headcount" value={s.headcount} hint={`${s.yes} yes, ${s.maybe} maybe, ${s.pending} pending`} />
        <Stat label="Declined" value={s.no} />
        <Stat label="Planned for" value={plates} hint={s.headcount > plates ? `${s.headcount - plates} more than planned. Update the plan.` : `${plates - s.headcount} seats of headroom`} tone={s.headcount > plates ? "bad" : "good"} />
      </div>
      {Object.keys(s.dietary).length > 0 && <p className="caption-2 text-muted">Diet split of confirmed guests: {Object.entries(s.dietary).map(([d, n]) => `${d.replace("_", " ")} ${n}`).join(", ")}. Share this with your caterer three days before.</p>}
      <GuestManager eventId={id} guests={guests} />
    </div>
  );
}
