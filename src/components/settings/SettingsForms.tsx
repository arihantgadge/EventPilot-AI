"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Copy, Key, Lightning } from "@phosphor-icons/react/dist/ssr";
import { CITIES } from "@/lib/types";
import { Badge, Button, Card, CardHeader, Field, Input, Select } from "../ui";
import { api } from "../ui/client";
import { useToast } from "../ui/Toast";

interface Prefs { priceAlerts?: boolean; autoMonitor?: boolean; defaultDiet?: string; contingencyPercent?: number }

export function SettingsForms({ user, prefs, ai, hasToken, origin }: { user: { name: string; phone: string | null; city: string | null; language: string; email: string; role: string }; prefs: Prefs; ai: { mode: string; reason: string; model: string | null }; hasToken: boolean; origin: string }) {
  const { show } = useToast();
  const router = useRouter();
  const [p, setP] = useState({ name: user.name, phone: user.phone ?? "", city: user.city ?? "Pune", language: user.language });
  const [pr, setPr] = useState<Prefs>({ priceAlerts: true, autoMonitor: true, defaultDiet: "veg", contingencyPercent: 5, ...prefs });
  const [pw, setPw] = useState({ current: "", next: "" });
  const [token, setToken] = useState<string | null>(null);
  const [tokenExists, setTokenExists] = useState(hasToken);
  const [busy, setBusy] = useState<string | null>(null);

  const post = async (key: string, body: unknown, done: string) => {
    setBusy(key);
    try { const r = await api<{ token?: string }>("/api/settings", { method: "POST", json: body }); show(done); router.refresh(); return r; }
    catch (err) { show(err instanceof Error ? err.message : "Save failed", "error"); return null; }
    finally { setBusy(null); }
  };

  const config = JSON.stringify({ mcpServers: { eventpilot: { type: "http", url: `${origin}/api/mcp`, headers: { Authorization: `Bearer ${token ?? "<your token>"}` } } } }, null, 2);

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <CardHeader title="Profile" subtitle={user.email} flush className="mb-4" />
        <form onSubmit={(e) => { e.preventDefault(); if (p.name.trim().length < 2) return show("Enter your name", "error"); post("profile", { action: "profile", ...p }, "Profile saved"); }} className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="s-name"><Input id="s-name" value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} /></Field>
          <Field label="Phone" htmlFor="s-phone"><Input id="s-phone" value={p.phone} onChange={(e) => setP({ ...p, phone: e.target.value })} /></Field>
          <Field label="Default city" htmlFor="s-city"><Select id="s-city" value={p.city} onChange={(e) => setP({ ...p, city: e.target.value })}>{CITIES.map((c) => <option key={c}>{c}</option>)}</Select></Field>
          <Field label="Assistant language" htmlFor="s-lang"><Select id="s-lang" value={p.language} onChange={(e) => setP({ ...p, language: e.target.value })}><option value="en">English</option><option value="hi">हिंदी (Hindi)</option><option value="mr">मराठी (Marathi)</option></Select></Field>
          <div className="sm:col-span-2"><Button type="submit" loading={busy === "profile"}>Save profile</Button></div>
        </form>
      </Card>

      {user.role !== "vendor" && (
        <Card className="p-6">
          <CardHeader title="Planning preferences" flush className="mb-4" />
          <div className="space-y-3">
            {([["priceAlerts", "Alert me when a vendor in my plan changes price"], ["autoMonitor", "Run the Monitoring Agent automatically when a vendor cancels"]] as const).map(([k, label]) => (
              <label key={k} className="flex items-center justify-between gap-4 rounded-xl border border-line bg-white px-4 py-3 body-6">
                {label}
                <input type="checkbox" role="switch" checked={!!pr[k]} onChange={(e) => setPr({ ...pr, [k]: e.target.checked })} className="size-5 accent-plum-700" />
              </label>
            ))}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Default menu" htmlFor="s-diet"><Select id="s-diet" value={pr.defaultDiet} onChange={(e) => setPr({ ...pr, defaultDiet: e.target.value })}><option value="veg">Vegetarian</option><option value="jain">Jain</option><option value="vegan">Vegan</option><option value="non_veg">Non vegetarian</option><option value="mixed">Veg and non veg</option></Select></Field>
              <Field label="Contingency reserve" htmlFor="s-cont" hint="Share of budget the Budget Agent holds back"><Select id="s-cont" value={pr.contingencyPercent} onChange={(e) => setPr({ ...pr, contingencyPercent: Number(e.target.value) })}>{[0, 5, 8, 10, 15].map((n) => <option key={n} value={n}>{n}%</option>)}</Select></Field>
            </div>
            <Button onClick={() => post("prefs", { action: "preferences", preferences: pr }, "Preferences saved")} loading={busy === "prefs"}>Save preferences</Button>
          </div>
        </Card>
      )}

      <Card id="ai" className="scroll-mt-24 p-6">
        <CardHeader title="AI model" subtitle="Credentials live only on the server; the browser never sees them" flush className="mb-4" action={<Badge tone={ai.mode === "claude" ? "good" : "marigold"}>{ai.mode === "claude" ? `Claude connected · ${ai.model}` : "Demonstration mode"}</Badge>} />
        <p className="body-6 text-plum-900">{ai.reason}</p>
        {ai.mode !== "claude" && (
          <div className="mt-4 space-y-2 rounded-xl bg-ivory-200 p-4 caption-2 text-plum-900">
            <p className="title-4">Connect Claude</p>
            <p>On the machine running the server, sign in once with <code className="rounded bg-white px-1">ant auth login</code>, or set <code className="rounded bg-white px-1">ANTHROPIC_API_KEY</code> in <code className="rounded bg-white px-1">.env.local</code>, then restart the server.</p>
            <p>Demonstration mode still runs every agent on real marketplace data. Only language understanding, summaries, drafts and PDF reading use built in parsers and templates.</p>
          </div>
        )}
      </Card>

      {user.role !== "vendor" && (
        <Card className="p-6">
          <CardHeader title="MCP access" subtitle="Use EventPilot's tools from Claude Code, Claude Desktop or any MCP client" flush className="mb-4" />
          <div className="flex flex-wrap gap-2">
            <Button variant="plum" loading={busy === "token"} onClick={async () => { const r = await post("token", { action: "mcp_token" }, "New token created. Copy it now; it is shown once."); if (r?.token) { setToken(r.token); setTokenExists(true); } }}><Key size={16} /> {tokenExists ? "Rotate token" : "Create token"}</Button>
            {tokenExists && <Button variant="secondary" loading={busy === "revoke"} onClick={async () => { await post("revoke", { action: "revoke_mcp" }, "Token revoked"); setToken(null); setTokenExists(false); }}>Revoke</Button>}
          </div>
          {token && <p className="mt-3 break-all rounded-lg bg-marigold-100 px-3 py-2 font-mono text-xs text-plum-950">{token}</p>}
          <div className="relative mt-4">
            <pre className="overflow-x-auto rounded-xl bg-plum-950 p-4 font-mono text-xs text-plum-100">{config}</pre>
            <button onClick={() => { navigator.clipboard.writeText(config); show("Configuration copied"); }} className="absolute right-2 top-2 rounded-lg bg-plum-800 p-2 text-plum-100 hover:bg-plum-700" aria-label="Copy configuration"><Copy size={14} /></button>
          </div>
          <p className="caption-5 mt-2 text-muted"><Lightning size={12} className="inline" /> 13 tools: vendor search, availability, market rates, equipment bundles, plans, budgets, requirement changes, schedules, monitoring, guests, expenses and cart.</p>
        </Card>
      )}

      <Card className="p-6">
        <CardHeader title="Password" flush className="mb-4" />
        <form onSubmit={async (e) => { e.preventDefault(); if (pw.next.length < 8) return show("New password needs at least 8 characters", "error"); if (await post("pw", { action: "password", ...pw }, "Password changed")) setPw({ current: "", next: "" }); }} className="grid gap-4 sm:grid-cols-3">
          <Field label="Current" htmlFor="pw-cur"><Input id="pw-cur" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></Field>
          <Field label="New" htmlFor="pw-new" hint="At least 8 characters"><Input id="pw-new" type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></Field>
          <div className="flex items-end"><Button type="submit" variant="secondary" loading={busy === "pw"}>Change password</Button></div>
        </form>
      </Card>
    </div>
  );
}
