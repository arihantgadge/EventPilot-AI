import { all } from "./db";

export interface Participant { id: number; name: string; upi: string | null }
export interface Expense { id: number; title: string; amount: number; paid_by: number; split_type: "equal" | "shares"; splits: Record<string, number>; created_at: string }
export interface Settlement { id: number; from_id: number; to_id: number; amount: number; created_at: string }

/**
 * Each expense is split among participants either equally or by share weights.
 * Rupee remainders go to the first participants so splits always add up exactly.
 */
export function shareOf(expense: Pick<Expense, "amount" | "split_type" | "splits">, participantIds: number[]): Map<number, number> {
  const ids = Object.keys(expense.splits).map(Number).filter((id) => participantIds.includes(id));
  const members = ids.length ? ids : participantIds;
  const weights = members.map((id) => (expense.split_type === "shares" ? Math.max(0, expense.splits[String(id)] ?? 0) : 1));
  const totalWeight = weights.reduce((a, b) => a + b, 0) || members.length;
  const out = new Map<number, number>();
  let assigned = 0;
  members.forEach((id, i) => {
    const share = Math.floor((expense.amount * (weights[i] || (totalWeight === members.length ? 1 : 0))) / totalWeight);
    out.set(id, share);
    assigned += share;
  });
  let remainder = expense.amount - assigned;
  for (let i = 0; remainder > 0; i = (i + 1) % members.length) {
    if (weights[i] > 0 || expense.split_type === "equal") {
      out.set(members[i], (out.get(members[i]) ?? 0) + 1);
      remainder--;
    }
  }
  return out;
}

export function computeBalances(participants: Participant[], expenses: Pick<Expense, "amount" | "paid_by" | "split_type" | "splits">[], settlements: Pick<Settlement, "from_id" | "to_id" | "amount">[] = []) {
  const ids = participants.map((p) => p.id);
  const paid = new Map(ids.map((id) => [id, 0]));
  const owed = new Map(ids.map((id) => [id, 0]));
  for (const e of expenses) {
    paid.set(e.paid_by, (paid.get(e.paid_by) ?? 0) + e.amount);
    for (const [id, share] of shareOf(e, ids)) owed.set(id, (owed.get(id) ?? 0) + share);
  }
  const net = new Map(ids.map((id) => [id, (paid.get(id) ?? 0) - (owed.get(id) ?? 0)]));
  for (const s of settlements) {
    net.set(s.from_id, (net.get(s.from_id) ?? 0) + s.amount);
    net.set(s.to_id, (net.get(s.to_id) ?? 0) - s.amount);
  }
  return participants.map((p) => ({ id: p.id, name: p.name, upi: p.upi, paid: paid.get(p.id) ?? 0, share: owed.get(p.id) ?? 0, balance: net.get(p.id) ?? 0 }));
}

/** Greedy settlement: the largest debtor pays the largest creditor until everyone is square. Produces at most n − 1 transfers. */
export function minimiseTransfers(balances: { id: number; name: string; balance: number }[]) {
  const debtors = balances.filter((b) => b.balance < 0).map((b) => ({ ...b, left: -b.balance })).sort((a, b) => b.left - a.left);
  const creditors = balances.filter((b) => b.balance > 0).map((b) => ({ ...b, left: b.balance })).sort((a, b) => b.left - a.left);
  const transfers: { fromId: number; from: string; toId: number; to: string; amount: number }[] = [];
  let i = 0, j = 0;
  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(debtors[i].left, creditors[j].left);
    if (amount > 0) transfers.push({ fromId: debtors[i].id, from: debtors[i].name, toId: creditors[j].id, to: creditors[j].name, amount });
    debtors[i].left -= amount;
    creditors[j].left -= amount;
    if (debtors[i].left === 0) i++;
    if (creditors[j].left === 0) j++;
  }
  return transfers;
}

export function loadExpenseState(eventId: number) {
  const participants = all<Participant>("SELECT id, name, upi FROM expense_participants WHERE event_id = ? ORDER BY id", eventId);
  const expenses = all<Omit<Expense, "splits"> & { splits: string }>("SELECT * FROM expenses WHERE event_id = ? ORDER BY id DESC", eventId)
    .map((e) => ({ ...e, splits: JSON.parse(e.splits) as Record<string, number> }));
  const settlements = all<Settlement>("SELECT * FROM settlements WHERE event_id = ? ORDER BY id DESC", eventId);
  const balances = computeBalances(participants, expenses, settlements);
  return {
    participants,
    expenses,
    settlements,
    balances,
    suggested: minimiseTransfers(balances),
    total: expenses.reduce((s, e) => s + e.amount, 0),
  };
}
