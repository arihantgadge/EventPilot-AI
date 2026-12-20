import { fail } from "@/lib/api";
import { getCurrentUser } from "@/lib/auth";
import { samplePdf } from "@/lib/quotation";
import { getEvent } from "@/lib/repo/events";

/** Downloadable sample quotation (with deliberate issues) for demonstrating the analysis. */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return fail(401, "Sign in to continue.");
  const eventId = Number(new URL(req.url).searchParams.get("eventId"));
  const ev = eventId ? getEvent(eventId) : null;
  const bytes = await samplePdf(ev && ev.organizer_id === user.id ? ev.title : "Your event", ev?.date ?? "To be confirmed");
  return new Response(new Uint8Array(bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": 'attachment; filename="royal-feast-quotation.pdf"' } });
}
