import { AppShell } from "@/components/AppShell";
import { requireUser } from "@/lib/auth";
import { aiStatus } from "@/lib/ai/client";
import { ensureDemoEvents } from "@/lib/db/seed";
import { cartCount } from "@/lib/repo/cart";
import { listEventsForUser } from "@/lib/repo/events";
import { unreadCount } from "@/lib/repo/notifications";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await ensureDemoEvents();
  const user = await requireUser();
  const events = user.role === "vendor" ? [] : listEventsForUser(user.id).map((e) => ({ id: e.id, title: e.title, date: e.date, status: e.status }));
  return (
    <AppShell user={{ name: user.name, email: user.email, role: user.role }} events={events} aiMode={aiStatus().mode} initialUnread={unreadCount(user.id)} initialCart={cartCount(user.id)}>
      {children}
    </AppShell>
  );
}
