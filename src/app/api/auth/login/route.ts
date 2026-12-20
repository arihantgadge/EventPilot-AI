import { z } from "zod";
import { fail, ok, parseBody, withErrors } from "@/lib/api";
import { createSession, findUserByEmail, verifyPassword } from "@/lib/auth-core";
import { setSessionCookie } from "@/lib/auth";
import { ensureDemoEvents } from "@/lib/db/seed";

const Body = z.object({ email: z.string().email("Enter a valid email address"), password: z.string().min(1, "Enter your password") });

export const POST = withErrors(async (req) => {
  const { email, password } = await parseBody(req, Body);
  const user = findUserByEmail(email);
  if (!user || !verifyPassword(password, user.password_hash)) return fail(401, "That email and password do not match. Check both and try again.");
  await ensureDemoEvents();
  const { token, expires } = createSession(user.id);
  await setSessionCookie(token, expires);
  return ok({ user: { id: user.id, name: user.name, role: user.role }, redirect: user.role === "vendor" ? "/vendor" : "/dashboard" });
});
