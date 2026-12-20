import { z } from "zod";
import { intParam, ok, parseBody, withUser } from "@/lib/api";
import { decideApproval } from "@/lib/repo/bookings";

const Body = z.object({ decision: z.enum(["approve", "reject"]) });

export const POST = withUser<{ params: Promise<{ id: string }> }>(async (req, { params, user }) => {
  const id = intParam((await params).id);
  const { decision } = await parseBody(req, Body);
  return ok(decideApproval(id, user.id, decision));
}, { role: "organizer" });
