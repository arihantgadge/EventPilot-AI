import { z } from "zod";
import { ApiError, intParam, ok, parseBody, withUser } from "@/lib/api";
import { get, run } from "@/lib/db";
import { loadExpenseState } from "@/lib/expenses";
import { getEventForUser } from "@/lib/repo/events";

type Ctx = { params: Promise<{ id: string }> };

export const GET = withUser<Ctx>(async (_req, { params, user }) => {
  const id = intParam((await params).id);
  getEventForUser(id, user);
  return ok(loadExpenseState(id));
});

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("participant"), name: z.string().trim().min(2, "Enter a name"), upi: z.string().trim().optional() }),
  z.object({ action: z.literal("expense"), title: z.string().trim().min(2, "Describe the expense"), amount: z.number().int().min(1, "Amount must be at least ₹1"), paidBy: z.number().int(), splitType: z.enum(["equal", "shares"]), splits: z.record(z.string(), z.number().min(0)) }),
  z.object({ action: z.literal("settle"), fromId: z.number().int(), toId: z.number().int(), amount: z.number().int().min(1) }),
  z.object({ action: z.literal("delete_expense"), expenseId: z.number().int() }),
  z.object({ action: z.literal("delete_participant"), participantId: z.number().int() }),
]);

export const POST = withUser<Ctx>(async (req, { params, user }) => {
  const id = intParam((await params).id);
  getEventForUser(id, user);
  const b = await parseBody(req, Body);
  const owns = (pid: number) => { if (!get("SELECT id FROM expense_participants WHERE id = ? AND event_id = ?", pid, id)) throw new ApiError(400, "Unknown participant."); };
  switch (b.action) {
    case "participant":
      run("INSERT INTO expense_participants (event_id, name, upi) VALUES (?, ?, ?)", id, b.name, b.upi || null);
      break;
    case "expense": {
      owns(b.paidBy);
      const members = Object.entries(b.splits).filter(([, w]) => w > 0);
      if (members.length === 0) throw new ApiError(400, "Pick at least one person to split with.");
      members.forEach(([pid]) => owns(Number(pid)));
      run("INSERT INTO expenses (event_id, title, amount, paid_by, split_type, splits) VALUES (?, ?, ?, ?, ?, ?)", id, b.title, b.amount, b.paidBy, b.splitType, JSON.stringify(Object.fromEntries(members)));
      break;
    }
    case "settle":
      owns(b.fromId); owns(b.toId);
      run("INSERT INTO settlements (event_id, from_id, to_id, amount) VALUES (?, ?, ?, ?)", id, b.fromId, b.toId, b.amount);
      break;
    case "delete_expense":
      run("DELETE FROM expenses WHERE id = ? AND event_id = ?", b.expenseId, id);
      break;
    case "delete_participant": {
      const used = get("SELECT id FROM expenses WHERE event_id = ? AND (paid_by = ? OR splits LIKE ?)", id, b.participantId, `%"${b.participantId}"%`);
      if (used) throw new ApiError(409, "This person is part of an expense. Delete those expenses first.");
      run("DELETE FROM expense_participants WHERE id = ? AND event_id = ?", b.participantId, id);
      break;
    }
  }
  return ok(loadExpenseState(id));
}, { role: "organizer" });
