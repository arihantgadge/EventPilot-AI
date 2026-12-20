import { describe, expect, it } from "vitest";
import { computeBalances, minimiseTransfers, shareOf } from "@/lib/expenses";

const people = [{ id: 1, name: "A", upi: null }, { id: 2, name: "B", upi: null }, { id: 3, name: "C", upi: null }];

describe("group expense splitting", () => {
  it("splits equally and assigns rupee remainders so totals match", () => {
    const s = shareOf({ amount: 100, split_type: "equal", splits: { 1: 1, 2: 1, 3: 1 } }, [1, 2, 3]);
    expect([...s.values()].reduce((a, b) => a + b, 0)).toBe(100);
    expect([...s.values()].sort()).toEqual([33, 33, 34]);
  });

  it("splits by shares", () => {
    const s = shareOf({ amount: 1000, split_type: "shares", splits: { 1: 1, 2: 3, 3: 0 } }, [1, 2, 3]);
    expect(s.get(1)).toBe(250);
    expect(s.get(2)).toBe(750);
    expect(s.get(3) ?? 0).toBe(0);
  });

  it("balances sum to zero and settle with at most n−1 transfers", () => {
    const balances = computeBalances(people, [
      { amount: 3000, paid_by: 1, split_type: "equal", splits: { 1: 1, 2: 1, 3: 1 } },
      { amount: 900, paid_by: 2, split_type: "equal", splits: { 1: 1, 2: 1, 3: 1 } },
    ]);
    expect(balances.reduce((s, b) => s + b.balance, 0)).toBe(0);
    const t = minimiseTransfers(balances);
    expect(t.length).toBeLessThanOrEqual(2);
    expect(t.reduce((s, x) => s + x.amount, 0)).toBe(balances.filter((b) => b.balance > 0).reduce((s, b) => s + b.balance, 0));
  });

  it("recorded settlements reduce balances", () => {
    const b = computeBalances(people.slice(0, 2), [{ amount: 1000, paid_by: 1, split_type: "equal", splits: { 1: 1, 2: 1 } }], [{ from_id: 2, to_id: 1, amount: 500 }]);
    expect(b.every((x) => x.balance === 0)).toBe(true);
  });
});
