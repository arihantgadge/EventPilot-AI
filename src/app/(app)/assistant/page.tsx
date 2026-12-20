import type { Metadata } from "next";
import { AssistantChat } from "@/components/assistant/AssistantChat";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { aiStatus } from "@/lib/ai/client";
import { today } from "@/lib/dates";
import { listEventsForUser } from "@/lib/repo/events";

export const metadata: Metadata = { title: "AI assistant" };

export default async function AssistantPage({ searchParams }: { searchParams: Promise<{ event?: string }> }) {
  const user = await requireUser("organizer");
  const events = listEventsForUser(user.id);
  const requested = Number((await searchParams).event);
  const initial = events.find((e) => e.id === requested)?.id ?? events.find((e) => e.date >= today())?.id ?? null;
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="AI assistant" subtitle="Conversational planning in English, Hindi or Marathi, backed by the same tools the agents use." />
      <AssistantChat events={events.map((e) => ({ id: e.id, title: e.title }))} initialEventId={initial} aiMode={aiStatus().mode} />
    </div>
  );
}
