import { z } from "zod";
import { ok, parseBody, withUser } from "@/lib/api";
import { checkout } from "@/lib/repo/bookings";

const Body = z.object({
  method: z.enum(["upi", "card", "netbanking"]),
  upiId: z.string().trim().optional(),
  cardNumber: z.string().regex(/^[\d ]{12,23}$/, "Enter a valid card number").optional(),
  bank: z.string().optional(),
  contactName: z.string().trim().min(2, "Enter the contact name"),
  contactPhone: z.string().trim().regex(/^\+?[\d ]{10,15}$/, "Enter a valid phone number"),
});

export const POST = withUser(async (req, { user }) => {
  const b = await parseBody(req, Body);
  const result = checkout(user.id, { method: b.method, upiId: b.upiId, cardLast4: b.cardNumber?.replace(/\s/g, "").slice(-4), bank: b.bank, contactName: b.contactName, contactPhone: b.contactPhone });
  return ok(result, { status: 201 });
}, { role: "organizer" });
