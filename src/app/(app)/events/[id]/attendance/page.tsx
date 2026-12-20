import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { AttendanceDesk } from "@/components/events/AttendanceDesk";
import { EmptyState, LinkButton } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getEventForUser } from "@/lib/repo/events";
import { guestStats, listGuests } from "@/lib/repo/guests";

export default async function AttendancePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("organizer");
  const id = Number((await params).id);
  try { getEventForUser(id, user); } catch { notFound(); }
  const guests = listGuests(id);
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host") ?? "localhost:3000"}`;
  if (guests.length === 0) return <EmptyState title="No guests to check in" body="Add guests first. Each guest receives a QR pass for the check in desk." action={<LinkButton href={`/events/${id}/guests`}>Add guests</LinkButton>} />;
  return <AttendanceDesk eventId={id} guests={guests} stats={guestStats(guests)} origin={origin} />;
}
