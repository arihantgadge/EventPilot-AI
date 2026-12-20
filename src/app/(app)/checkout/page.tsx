import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckoutForm } from "@/components/commerce/CheckoutForm";
import { Card, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { formatINR } from "@/lib/format";
import { cartLines, cartTotals, validateCart } from "@/lib/repo/cart";

export const metadata: Metadata = { title: "Checkout" };

export default async function CheckoutPage() {
  const user = await requireUser("organizer");
  const lines = cartLines(user.id);
  if (lines.length === 0) redirect("/cart");
  const issues = validateCart(user.id);
  const t = cartTotals(lines);
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Checkout" subtitle="Demonstration payments: choose any method, nothing is charged." />
      {issues.length > 0 ? (
        <Card className="p-6"><p className="body-5 text-bad">Some items need attention before you can pay.</p><Link href="/cart" className="mt-2 inline-block button-sm text-plum-700 underline">Back to cart</Link></Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          <div className="lg:col-span-3"><CheckoutForm payable={t.payableNow} defaultName={user.name} defaultPhone={user.phone ?? ""} /></div>
          <Card className="h-fit p-6 lg:col-span-2">
            <h2 className="heading-6 text-plum-950">{lines.length} items</h2>
            <ul className="mt-4 space-y-2">{lines.map((l) => <li key={l.id} className="flex justify-between gap-3 caption-2"><span className="min-w-0 truncate">{l.quantity} × {l.title}</span><span className="tabular">{formatINR(l.unit_price * l.quantity * l.days)}</span></li>)}</ul>
            <dl className="mt-4 space-y-1 border-t border-line pt-4 body-6">
              <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd className="tabular">{formatINR(t.subtotal)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Platform fee</dt><dd className="tabular">{formatINR(t.platformFee)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Refundable deposits</dt><dd className="tabular">{formatINR(t.deposits)}</dd></div>
              <div className="flex justify-between body-1"><dt>Total today</dt><dd className="tabular">{formatINR(t.payableNow)}</dd></div>
            </dl>
          </Card>
        </div>
      )}
    </div>
  );
}
