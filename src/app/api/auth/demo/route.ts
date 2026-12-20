import { z } from "zod";
import { ok, parseBody, withErrors } from "@/lib/api";
import { createSession, findUserByEmail } from "@/lib/auth-core";
import { setSessionCookie } from "@/lib/auth";
import { DEMO_ORGANIZER, DEMO_VENDOR, ensureDemoEvents } from "@/lib/db/seed";
import { getDb } from "@/lib/db";

const Body = z.object({ role: z.enum(["organizer", "vendor"]).default("organizer") });

/** One click sign in to the seeded demonstration accounts. */
export const POST = withErrors(async (req) => {
  const { role } = await parseBody(req, Body);
  getDb();
  await ensureDemoEvents();
  const user = findUserByEmail(role === "vendor" ? DEMO_VENDOR.email : DEMO_ORGANIZER.email)!;
  const { token, expires } = createSession(user.id);
  await setSessionCookie(token, expires);
  return ok({ redirect: role === "vendor" ? "/vendor" : "/dashboard" });
});
