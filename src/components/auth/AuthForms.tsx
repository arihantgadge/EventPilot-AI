"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Storefront, UserCircle } from "@phosphor-icons/react/dist/ssr";
import { CATEGORIES, CATEGORY_LABELS, CITIES } from "@/lib/types";
import { Button, cn, Field, Input, Select } from "../ui";
import { api } from "../ui/client";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function DemoButtons() {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const go = async (role: "organizer" | "vendor") => {
    setBusy(role); setError(null);
    try {
      const res = await api<{ redirect: string }>("/api/auth/demo", { method: "POST", json: { role } });
      router.push(res.redirect);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start the demo.");
      setBusy(null);
    }
  };
  return (
    <div className="space-y-2">
      <div className="grid gap-2 sm:grid-cols-2">
        <Button type="button" variant="plum" onClick={() => go("organizer")} loading={busy === "organizer"}><UserCircle size={18} /> Demo organizer</Button>
        <Button type="button" variant="secondary" onClick={() => go("vendor")} loading={busy === "vendor"}><Storefront size={18} /> Demo vendor</Button>
      </div>
      {error && <p className="caption-1 text-bad" role="alert">{error}</p>}
    </div>
  );
}

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!EMAIL.test(email)) next.email = "Enter a valid email address.";
    if (!password) next.password = "Enter your password.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const res = await api<{ redirect: string }>("/api/auth/login", { method: "POST", json: { email, password } });
      router.push(res.redirect);
      router.refresh();
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : "Sign in failed." });
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Field label="Email" htmlFor="email" error={errors.email}><Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!errors.email} /></Field>
      <Field label="Password" htmlFor="password" error={errors.password}><Input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={!!errors.password} /></Field>
      {errors.form && <p className="caption-1 rounded-lg bg-bad-bg px-3 py-2 text-bad" role="alert">{errors.form}</p>}
      <Button type="submit" className="w-full" loading={busy}>{busy ? "Signing in" : "Sign in"}</Button>
      <p className="caption-2 text-center text-muted">New here? <Link href="/register" className="text-plum-700 underline">Create an account</Link></p>
    </form>
  );
}

export function RegisterForm() {
  const router = useRouter();
  const [role, setRole] = useState<"organizer" | "vendor">("organizer");
  const [form, setForm] = useState({ name: "", email: "", password: "", city: "Pune", business: "", category: "catering", area: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (form.name.trim().length < 2) next.name = "Enter your full name.";
    if (!EMAIL.test(form.email)) next.email = "Enter a valid email address.";
    if (form.password.length < 8) next.password = "Use at least 8 characters.";
    if (role === "vendor" && form.business.trim().length < 2) next.business = "Enter your business name.";
    if (role === "vendor" && form.area.trim().length < 2) next.area = "Enter your area, for example Kothrud.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const res = await api<{ redirect: string }>("/api/auth/register", { method: "POST", json: { name: form.name, email: form.email, password: form.password, role, city: form.city, business: role === "vendor" ? { name: form.business, category: form.category, area: form.area } : undefined } });
      router.push(res.redirect);
      router.refresh();
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : "Registration failed." });
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div role="radiogroup" aria-label="Account type" className="grid grid-cols-2 gap-2">
        {(["organizer", "vendor"] as const).map((r) => (
          <button key={r} type="button" role="radio" aria-checked={role === r} onClick={() => setRole(r)} className={cn("rounded-xl border px-3 py-3 text-left transition-colors duration-300 ease-expo", role === r ? "border-plum-600 bg-plum-50 ring-2 ring-plum-200" : "border-line bg-white hover:bg-ivory-200")}>
            <span className="title-4 block text-plum-950">{r === "organizer" ? "I'm organizing" : "I'm a vendor"}</span>
            <span className="caption-5 text-muted">{r === "organizer" ? "Plan and book events" : "List services and rentals"}</span>
          </button>
        ))}
      </div>
      <Field label="Full name" htmlFor="name" error={errors.name}><Input id="name" autoComplete="name" value={form.name} onChange={set("name")} aria-invalid={!!errors.name} /></Field>
      <Field label="Email" htmlFor="remail" error={errors.email}><Input id="remail" type="email" autoComplete="email" value={form.email} onChange={set("email")} aria-invalid={!!errors.email} /></Field>
      <Field label="Password" htmlFor="rpassword" error={errors.password} hint="At least 8 characters"><Input id="rpassword" type="password" autoComplete="new-password" value={form.password} onChange={set("password")} aria-invalid={!!errors.password} /></Field>
      <Field label="City" htmlFor="city"><Select id="city" value={form.city} onChange={set("city")}>{CITIES.map((c) => <option key={c}>{c}</option>)}</Select></Field>
      {role === "vendor" && (
        <div className="space-y-4 rounded-xl border border-line bg-ivory-50 p-4">
          <Field label="Business name" htmlFor="business" error={errors.business}><Input id="business" value={form.business} onChange={set("business")} aria-invalid={!!errors.business} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Category" htmlFor="category"><Select id="category" value={form.category} onChange={set("category")}>{CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}</Select></Field>
            <Field label="Area" htmlFor="area" error={errors.area}><Input id="area" value={form.area} onChange={set("area")} aria-invalid={!!errors.area} /></Field>
          </div>
        </div>
      )}
      {errors.form && <p className="caption-1 rounded-lg bg-bad-bg px-3 py-2 text-bad" role="alert">{errors.form}</p>}
      <Button type="submit" className="w-full" loading={busy}>{busy ? "Creating account" : "Create account"}</Button>
      <p className="caption-2 text-center text-muted">Already registered? <Link href="/login" className="text-plum-700 underline">Sign in</Link></p>
    </form>
  );
}
