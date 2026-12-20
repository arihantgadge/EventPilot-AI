import { cookies } from "next/headers";
import { ok, withErrors } from "@/lib/api";
import { deleteSession } from "@/lib/auth-core";
import { clearSessionCookie, SESSION_COOKIE } from "@/lib/auth";

export const POST = withErrors(async () => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (token) deleteSession(token);
  await clearSessionCookie();
  return ok({ redirect: "/" });
});
