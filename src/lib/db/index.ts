import path from "node:path";
import fs from "node:fs";
import { SCHEMA_SQL, SCHEMA_VERSION } from "./schema";
import { seedDatabase } from "./seed";

// node:sqlite is loaded through process.getBuiltinModule so bundlers never try to resolve it.
type SqliteModule = typeof import("node:sqlite");
type Database = import("node:sqlite").DatabaseSync;
export type SqlValue = string | number | bigint | null | Uint8Array;

const g = globalThis as unknown as { __epDb?: Database; __epSeeding?: boolean };

function openDatabase(): Database {
  const sqlite = process.getBuiltinModule("node:sqlite") as SqliteModule;
  const configured = process.env.EP_DB_PATH?.trim();
  const file = configured || path.join(process.cwd(), "data", "eventpilot.db");
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new sqlite.DatabaseSync(file);
  db.exec("PRAGMA foreign_keys = ON;");
  if (file !== ":memory:") db.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;");
  db.exec(SCHEMA_SQL);
  return db;
}

export function getDb(): Database {
  if (!g.__epDb) {
    g.__epDb = openDatabase();
    const row = g.__epDb.prepare("SELECT value FROM meta WHERE key = 'seeded'").get() as { value: string } | undefined;
    if (!row && !g.__epSeeding) {
      g.__epSeeding = true;
      try {
        // The seeder imports this module too; ESM live bindings make the cycle safe
        // because neither side calls the other while it is being evaluated.
        seedDatabase();
      } finally {
        g.__epSeeding = false;
      }
    }
  }
  return g.__epDb;
}

/** Re-open the database (used by tests and the seed script). */
export function resetDbConnection() {
  if (g.__epDb) {
    try { g.__epDb.close(); } catch { /* already closed */ }
  }
  g.__epDb = undefined;
}

// node:sqlite returns null-prototype rows; copy them into plain objects so they
// serialise cleanly (React Server Components refuse null-prototype objects).
const plain = <T>(row: unknown): T => ({ ...(row as object) }) as T;

export function all<T>(sql: string, ...params: SqlValue[]): T[] {
  return getDb().prepare(sql).all(...params).map((r) => plain<T>(r));
}

export function get<T>(sql: string, ...params: SqlValue[]): T | undefined {
  const row = getDb().prepare(sql).get(...params);
  return row ? plain<T>(row) : undefined;
}

export function run(sql: string, ...params: SqlValue[]) {
  const res = getDb().prepare(sql).run(...params);
  return { changes: Number(res.changes), lastId: Number(res.lastInsertRowid) };
}

let txDepth = 0;
/** Runs fn inside a transaction (nested calls use savepoints). */
export function tx<T>(fn: () => T): T {
  const db = getDb();
  const sp = `sp_${txDepth}`;
  if (txDepth === 0) db.exec("BEGIN IMMEDIATE");
  else db.exec(`SAVEPOINT ${sp}`);
  txDepth++;
  try {
    const result = fn();
    txDepth--;
    if (txDepth === 0) db.exec("COMMIT");
    else db.exec(`RELEASE ${sp}`);
    return result;
  } catch (err) {
    txDepth--;
    if (txDepth === 0) db.exec("ROLLBACK");
    else db.exec(`ROLLBACK TO ${sp}; RELEASE ${sp}`);
    throw err;
  }
}

export function json<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export { SCHEMA_VERSION };
