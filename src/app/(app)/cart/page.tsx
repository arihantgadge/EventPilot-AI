import type { Metadata } from "next";
import { CartView } from "@/components/commerce/CartView";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { cartLines, cartTotals, validateCart } from "@/lib/repo/cart";
import { listEventsForUser } from "@/lib/repo/events";

export const metadata: Metadata = { title: "Cart" };

export default async function CartPage() {
  const user = await requireUser("organizer");
  const lines = cartLines(user.id);
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Cart" subtitle="Items are grouped by event so each booking lands on the right date and budget." />
      <CartView initialLines={lines} initialTotals={cartTotals(lines)} issues={validateCart(user.id)} events={listEventsForUser(user.id).filter((e) => e.status !== "completed").map((e) => ({ id: e.id, title: e.title, date: e.date, budget: e.budget }))} />
    </div>
  );
}
