import type { Metadata } from "next";
import { NotificationList } from "@/components/notifications/NotificationList";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listNotifications } from "@/lib/repo/notifications";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const user = await requireUser();
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Notification center" subtitle="Real time updates from agents, vendors, guests and payments." />
      <NotificationList items={listNotifications(user.id, { limit: 100 })} />
    </div>
  );
}
