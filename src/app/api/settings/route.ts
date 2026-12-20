import { z } from "zod";
import { ApiError, ok, parseBody, withUser } from "@/lib/api";
import { get, run } from "@/lib/db";
import { hashPassword, randomToken, sha256, verifyPassword } from "@/lib/auth-core";
import { LANGUAGES } from "@/lib/types";

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("profile"), name: z.string().trim().min(2), phone: z.string().trim().max(20).optional(), city: z.string().trim().min(2), language: z.enum(LANGUAGES) }),
  z.object({ action: z.literal("preferences"), preferences: z.object({ emailUpdates: z.boolean(), priceAlerts: z.boolean(), autoMonitor: z.boolean(), defaultDiet: z.string(), contingencyPercent: z.number().min(0).max(20) }).partial() }),
  z.object({ action: z.literal("password"), current: z.string().min(1), next: z.string().min(8, "Use at least 8 characters") }),
  z.object({ action: z.literal("mcp_token") }),
  z.object({ action: z.literal("revoke_mcp") }),
]);

export const POST = withUser(async (req, { user }) => {
  const b = await parseBody(req, Body);
  switch (b.action) {
    case "profile":
      run("UPDATE users SET name = ?, phone = ?, city = ?, language = ? WHERE id = ?", b.name, b.phone ?? null, b.city, b.language, user.id);
      return ok({ ok: true });
    case "preferences": {
      const current = JSON.parse(user.preferences || "{}");
      run("UPDATE users SET preferences = ? WHERE id = ?", JSON.stringify({ ...current, ...b.preferences }), user.id);
      return ok({ ok: true });
    }
    case "password": {
      const row = get<{ password_hash: string }>("SELECT password_hash FROM users WHERE id = ?", user.id)!;
      if (!verifyPassword(b.current, row.password_hash)) throw new ApiError(400, "Your current password is incorrect.");
      run("UPDATE users SET password_hash = ? WHERE id = ?", hashPassword(b.next), user.id);
      return ok({ ok: true });
    }
    case "mcp_token": {
      const token = `ep_mcp_${randomToken(24)}`;
      run("UPDATE users SET mcp_token_hash = ? WHERE id = ?", sha256(token), user.id);
      return ok({ token });
    }
    case "revoke_mcp":
      run("UPDATE users SET mcp_token_hash = NULL WHERE id = ?", user.id);
      return ok({ ok: true });
  }
});
