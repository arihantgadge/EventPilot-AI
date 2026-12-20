import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { userFromMcpToken, userFromSessionToken, type User } from "./auth-core";

export const SESSION_COOKIE = "ep_session";

export async function getCurrentUser(): Promise<User | null> {
  const jar = await cookies();
  const user = userFromSessionToken(jar.get(SESSION_COOKIE)?.value);
  if (user) return user;
  // Bearer tokens let MCP clients and scripts call the API without a browser session.
  const auth = (await headers()).get("authorization");
  if (auth?.startsWith("Bearer ")) return userFromMcpToken(auth.slice(7).trim());
  return null;
}

/** For server components and pages: redirects to /login when signed out. */
export async function requireUser(role?: User["role"]): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (role && user.role !== role && user.role !== "admin") {
    redirect(user.role === "vendor" ? "/vendor" : "/dashboard");
  }
  return user;
}

export async function setSessionCookie(token: string, expires: Date) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires,
  });
}

export async function clearSessionCookie() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

export type { User };
