"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Bank, CheckCircle, CreditCard, LockSimple, QrCode } from "@phosphor-icons/react/dist/ssr";
import { formatINR } from "@/lib/format";
import { useCart } from "../AppShell";
import { Button, Card, cn, Field, Input, Select } from "../ui";
import { api } from "../ui/client";

export function CheckoutForm({ payable, defaultName, defaultPhone }: { payable: number; defaultName: string; defaultPhone: string }) {
  const [method, setMethod] = useState<"upi" | "card" | "netbanking">("upi");
  const [f, setF] = useState({ upiId: "", cardNumber: "", expiry: "", cvv: "", bank: "", contactName: defaultName, contactPhone: defaultPhone });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ paymentRef: string; paid: number } | null>(null);
  const { refresh } = useCart();
  const router = useRouter();

  const validate = () => {
    const e: Record<string, string> = {};
    if (f.contactName.trim().length < 2) e.contactName = "Enter the contact name.";
    if (!/^\+?[\d ]{10,15}$/.test(f.contactPhone.trim())) e.contactPhone = "Enter a valid phone number.";
    if (method === "upi" && !/^[\w.-]{2,}@[a-z]{2,}$/i.test(f.upiId)) e.upiId = "Enter a UPI id like name@okhdfc.";
    if (method === "card") {
      if (!/^\d{12,19}$/.test(f.cardNumber.replace(/\s/g, ""))) e.cardNumber = "Enter a valid card number.";
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(f.expiry)) e.expiry = "Use MM/YY.";
      if (!/^\d{3,4}$/.test(f.cvv)) e.cvv = "3 or 4 digits.";
    }
    if (method === "netbanking" && !f.bank) e.bank = "Choose your bank.";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const pay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setBusy(true);
    try {
      const res = await api<{ paymentRef: string; paid: number }>("/api/checkout", { method: "POST", json: { method, upiId: f.upiId || undefined, cardNumber: f.cardNumber || undefined, bank: f.bank || undefined, contactName: f.contactName, contactPhone: f.contactPhone } });
      setDone(res);
      refresh();
      router.refresh();
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : "Payment failed. Try again." });
    } finally { setBusy(false); }
  };

  if (done) {
    return (
      <Card className="mx-auto max-w-lg p-8 text-center">
        <CheckCircle size={56} weight="fill" className="mx-auto text-good" />
        <h2 className="heading-5 mt-4 text-plum-950">Booking confirmed</h2>
        <p className="body-6 mt-2 text-muted">Paid {formatINR(done.paid)} · reference {done.paymentRef}. Vendors have been notified and the Monitoring Agent is now watching your bookings.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2"><Link href="/events" className="rounded-xl bg-marigold-500 px-3 py-2 button-md text-plum-950">View my events</Link><Link href="/notifications" className="rounded-xl border border-line px-3 py-2 button-md text-plum-900">Notifications</Link></div>
      </Card>
    );
  }

  const methods = [
    { id: "upi" as const, label: "UPI", icon: QrCode },
    { id: "card" as const, label: "Card", icon: CreditCard },
    { id: "netbanking" as const, label: "Net banking", icon: Bank },
  ];
  return (
    <form onSubmit={pay} noValidate className="space-y-6">
      <Card className="space-y-4 p-6">
        <h2 className="heading-6 text-plum-950">Contact for vendors</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Name" htmlFor="cname" error={errors.contactName}><Input id="cname" value={f.contactName} onChange={(e) => setF({ ...f, contactName: e.target.value })} aria-invalid={!!errors.contactName} /></Field>
          <Field label="Phone" htmlFor="cphone" error={errors.contactPhone}><Input id="cphone" value={f.contactPhone} onChange={(e) => setF({ ...f, contactPhone: e.target.value })} aria-invalid={!!errors.contactPhone} /></Field>
        </div>
      </Card>
      <Card className="space-y-4 p-6">
        <div className="flex items-center justify-between"><h2 className="heading-6 text-plum-950">Payment</h2><span className="rounded-full bg-marigold-100 px-2 py-0.5 caption-3 text-marigold-700">Simulated: no money moves</span></div>
        <div role="radiogroup" aria-label="Payment method" className="grid grid-cols-3 gap-2">
          {methods.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" role="radio" aria-checked={method === id} onClick={() => setMethod(id)} className={cn("flex flex-col items-center gap-1 rounded-xl border px-3 py-3 transition-colors duration-300 ease-expo", method === id ? "border-plum-600 bg-plum-50 ring-2 ring-plum-200" : "border-line bg-white hover:bg-ivory-200")}>
              <Icon size={22} className="text-plum-700" /><span className="title-4 text-plum-950">{label}</span>
            </button>
          ))}
        </div>
        {method === "upi" && <Field label="UPI id" htmlFor="upi" error={errors.upiId} hint="Use fail@upi to see a declined payment."><Input id="upi" value={f.upiId} onChange={(e) => setF({ ...f, upiId: e.target.value.trim() })} placeholder="name@okhdfc" aria-invalid={!!errors.upiId} /></Field>}
        {method === "card" && (
          <div className="grid gap-3 sm:grid-cols-4">
            <Field label="Card number" htmlFor="card" error={errors.cardNumber} hint="Ending 0002 is declined" className="sm:col-span-2"><Input id="card" inputMode="numeric" autoComplete="cc-number" value={f.cardNumber} onChange={(e) => setF({ ...f, cardNumber: e.target.value.replace(/[^\d ]/g, "") })} placeholder="4111 1111 1111 1111" aria-invalid={!!errors.cardNumber} /></Field>
            <Field label="Expiry" htmlFor="exp" error={errors.expiry}><Input id="exp" autoComplete="cc-exp" value={f.expiry} onChange={(e) => setF({ ...f, expiry: e.target.value })} placeholder="08/29" aria-invalid={!!errors.expiry} /></Field>
            <Field label="CVV" htmlFor="cvv" error={errors.cvv}><Input id="cvv" type="password" inputMode="numeric" autoComplete="cc-csc" value={f.cvv} onChange={(e) => setF({ ...f, cvv: e.target.value })} aria-invalid={!!errors.cvv} /></Field>
          </div>
        )}
        {method === "netbanking" && <Field label="Bank" htmlFor="bank" error={errors.bank}><Select id="bank" value={f.bank} onChange={(e) => setF({ ...f, bank: e.target.value })} aria-invalid={!!errors.bank}><option value="">Choose bank</option>{["HDFC Bank", "State Bank of India", "ICICI Bank", "Axis Bank", "Kotak Mahindra Bank", "Bank of Maharashtra"].map((b) => <option key={b}>{b}</option>)}</Select></Field>}
        {errors.form && <p className="caption-1 rounded-lg bg-bad-bg px-3 py-2 text-bad" role="alert">{errors.form}</p>}
        <Button type="submit" size="lg" className="w-full" loading={busy}><LockSimple size={18} weight="fill" /> {busy ? "Processing payment" : `Pay ${formatINR(payable)}`}</Button>
      </Card>
    </form>
  );
}
