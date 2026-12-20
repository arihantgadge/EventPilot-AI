// Resets the database and rebuilds the demonstration data: npm run seed
export {};
import fs from "node:fs";
import path from "node:path";

async function main() {
  const file = process.env.EP_DB_PATH?.trim() || path.join(process.cwd(), "data", "eventpilot.db");
  for (const f of [file, `${file}-wal`, `${file}-shm`]) if (fs.existsSync(f)) fs.rmSync(f);
  const { getDb, all } = await import("../src/lib/db/index");
  const { ensureDemoEvents } = await import("../src/lib/db/seed");
  getDb();
  await ensureDemoEvents();
  const counts = all<{ t: string; n: number }>(
    "SELECT 'vendors' AS t, COUNT(*) AS n FROM vendors UNION ALL SELECT 'listings', COUNT(*) FROM listings UNION ALL SELECT 'events', COUNT(*) FROM events UNION ALL SELECT 'bookings', COUNT(*) FROM order_items UNION ALL SELECT 'guests', COUNT(*) FROM guests",
  );
  console.log(`Seeded ${file}`);
  for (const c of counts) console.log(`  ${c.t}: ${c.n}`);
  console.log("\nDemo organizer: demo@eventpilot.ai / demo1234\nDemo vendor:    vendor@eventpilot.ai / vendor1234");
}
main().catch((e) => { console.error(e); process.exit(1); });
