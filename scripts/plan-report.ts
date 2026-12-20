export {};
// Prints every demo plan from a fresh in-memory database: npx tsx scripts/plan-report.ts
process.env.EP_DB_PATH = ":memory:";
process.env.EP_DEMO_MODE = "1";
async function main() {
  const { getDb, all } = await import("../src/lib/db/index");
  const { ensureDemoEvents } = await import("../src/lib/db/seed");
  const { latestVersion } = await import("../src/lib/repo/events");
  getDb();
  const t0 = Date.now();
  await ensureDemoEvents();
  console.log("demo seed ms", Date.now() - t0);
  for (const e of all<{ id: number; title: string; status: string; budget: number }>("SELECT id, title, status, budget FROM events")) {
    const v = latestVersion(e.id)!;
    console.log(`\n# ${e.title} [${e.status}] budget ${e.budget}`);
    for (const p of v.plan.packages) console.log(`  ${p.tier}: ${p.total} q${p.quality} within=${p.withinBudget} :: ${p.items.map((i) => `${i.category}=${i.vendorName}(${i.cost})`).join(", ")}`);
    console.log("  feasible", v.plan.feasibility.feasible, v.plan.feasibility.suggestions);
    console.log("  conflicts", v.plan.schedule.conflicts.map((c) => c.title));
    console.log("  negotiation", v.plan.negotiation.map((n) => `${n.vendorName} ${n.currentPrice}->${n.targetPrice} save ${n.potentialSaving}`));
    console.log("  monitoring", v.plan.monitoring.map((m) => `${m.check}:${m.status}`).join(", "));
    console.log("  summary:", v.plan.summary.slice(0, 300));
  }
  console.log("\nbookings", all("SELECT vendor_id, title, quantity, line_total, status FROM order_items WHERE event_id = 1"));

}
main().catch((e) => { console.error(e); process.exit(1); });
