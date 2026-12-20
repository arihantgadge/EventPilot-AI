import crypto from "node:crypto";
import { get, run } from "./db";

export interface User {
  id: number;
  name: string;
  email: string;
  role: "organizer" | "vendor" | "admin";
  phone: string | null;
  city: string | null;
  language: string;
  preferences: string;
  created_at: string;
}

const SESSION_DAYS = 14;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, salt, hash] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  return expected.length === candidate.length && crypto.timingSafeEqual(candidate, expected);
}

export function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function createSession(userId: number): { token: string; expires: Date } {
  const token = randomToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 86400000);
  run("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)", sha256(token), userId, expires.toISOString());
  return { token, expires };
}

export function deleteSession(token: string) {
  run("DELETE FROM sessions WHERE token_hash = ?", sha256(token));
}

export function userFromSessionToken(token: string | undefined | null): User | null {
  if (!token) return null;
  const row = get<User & { expires_at: string }>(
    `SELECT u.id, u.name, u.email, u.role, u.phone, u.city, u.language, u.preferences, u.created_at, s.expires_at
     FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?`,
    sha256(token),
  );
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    deleteSession(token);
    return null;
  }
  const { expires_at: _ignored, ...user } = row;
  return user;
}

export function userFromMcpToken(token: string | undefined | null): User | null {
  if (!token) return null;
  return (
    get<User>(
      "SELECT id, name, email, role, phone, city, language, preferences, created_at FROM users WHERE mcp_token_hash = ?",
      sha256(token),
    ) ?? null
  );
}

export function findUserByEmail(email: string) {
  return get<User & { password_hash: string }>("SELECT * FROM users WHERE email = ?", email.trim().toLowerCase());
}

export function createUser(input: { name: string; email: string; password: string; role: "organizer" | "vendor"; city?: string; phone?: string }): number {
  const res = run(
    "INSERT INTO users (name, email, password_hash, role, city, phone) VALUES (?, ?, ?, ?, ?, ?)",
    input.name.trim(),
    input.email.trim().toLowerCase(),
    hashPassword(input.password),
    input.role,
    input.city ?? "Pune",
    input.phone ?? null,
  );
  return res.lastId;
}
