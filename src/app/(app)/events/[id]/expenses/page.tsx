import { notFound } from "next/navigation";
import { ExpenseSplitter } from "@/components/events/ExpenseSplitter";
import { requireUser } from "@/lib/auth";
import { loadExpenseState } from "@/lib/expenses";
import { getEventForUser } from "@/lib/repo/events";

export default async function ExpensesPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("organizer");
  const id = Number((await params).id);
  try { getEventForUser(id, user); } catch { notFound(); }
  return <ExpenseSplitter eventId={id} initial={loadExpenseState(id)} />;
}
