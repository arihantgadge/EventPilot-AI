import type { Metadata } from "next";
import { headers } from "next/headers";
import { SettingsForms } from "@/components/settings/SettingsForms";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { aiStatus, MODEL } from "@/lib/ai/client";
import { get } from "@/lib/db";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser();
  const s = aiStatus();
  const hasToken = !!get<{ t: string | null }>("SELECT mcp_token_hash AS t FROM users WHERE id = ?", user.id)?.t;
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host") ?? "localhost:3000"}`;
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Settings" subtitle="Profile, planning defaults, AI connection and developer access." />
      <SettingsForms user={user} prefs={JSON.parse(user.preferences || "{}")} ai={{ mode: s.mode, reason: s.reason, model: s.enabled ? MODEL : null }} hasToken={hasToken} origin={origin} />
    </div>
  );
}
