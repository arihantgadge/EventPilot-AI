/**
 * End-to-end smoke test against a running server (default http://localhost:3000).
 *   npm run dev            # in one terminal
 *   npm run smoke          # in another;  BASE_URL=http://localhost:3100 npm run smoke
 * Exercises every major workflow through the real HTTP API with the demo accounts.
 */
export {};

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
let passed = 0;
const failures: string[] = [];

function check(name: string, cond: unknown, detail?: unknown) {
  if (cond) { passed++; console.log(`  ✓ ${name}`); }
  else { failures.push(name); console.log(`  ✗ ${name}`, detail ?? ""); }
}

class Client {
  cookie = "";
  async req(path: string, init: RequestInit & { json?: unknown } = {}) {
    const res = await fetch(BASE + path, {
      ...init,
      redirect: "manual",
      headers: { ...(init.json !== undefined ? { "Content-Type": "application/json" } : {}), ...(this.cookie ? { Cookie: this.cookie } : {}), ...init.headers },
      body: init.json !== undefined ? JSON.stringify(init.json) : init.body,
    });
    const set = res.headers.get("set-cookie");
    if (set?.includes("ep_session=")) this.cookie = set.split(";")[0];
    return res;
  }
  async json<T = any>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<{ status: number; body: T }> {
    const res = await this.req(path, init);
    const text = await res.text();
    let body: any = text;
    try { body = JSON.parse(text); } catch { /* not JSON */ }
    return { status: res.status, body };
  }
  async stream(path: string, json: unknown) {
    const res = await this.req(path, { method: "POST", json });
    const lines = (await res.text()).trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
    return { status: res.status, lines, complete: lines.find((l) => l.type === "complete"), error: lines.find((l) => l.type === "error") };
  }
}

async function main() {
  console.log(`Smoke testing ${BASE}\n`);
  const org = new Client();
  const vendor = new Client();
  const anon = new Client();

  console.log("Authentication and authorization");
  check("anonymous API call is rejected", (await anon.json("/api/cart")).status === 401);
  check("protected page redirects to login", [307, 308].includes((await anon.req("/dashboard")).status));
  check("wrong password is rejected", (await anon.json("/api/auth/login", { method: "POST", json: { email: "demo@eventpilot.ai", password: "nope" } })).status === 401);
  check("demo organizer signs in", (await org.json("/api/auth/demo", { method: "POST", json: { role: "organizer" } })).status === 200);
  check("demo vendor signs in", (await vendor.json("/api/auth/demo", { method: "POST", json: { role: "vendor" } })).status === 200);
  check("vendor cannot use organizer planner", (await vendor.json("/api/planner", { method: "POST", json: { prompt: "Farewell for 100 students in Pune within 40000" } })).status === 403);

  console.log("\nAI planner (multi-agent orchestration)");
  const plan = await org.stream("/api/planner", { prompt: "Organize a farewell party for 200 students in Pune within ₹50,000 next Saturday, including vegetarian catering, decoration, a venue, lighting and a sound system." });
  check("planner streams a completed plan", plan.complete, plan.error);
  const eventId: number = plan.complete?.eventId;
  const p = plan.complete?.plan;
  const agentsSeen = new Set(plan.lines.filter((l) => l.type === "activity").map((l) => l.event.agent));
  check("all eight agents reported", ["budget", "venue", "catering", "decoration", "rental", "negotiation", "scheduling", "monitoring"].every((a) => agentsSeen.has(a)), [...agentsSeen]);
  check("tool calls were logged", plan.lines.some((l) => l.type === "activity" && l.event.kind === "tool"));
  check("budget parsed as ₹50,000", p?.requirements.budget === 50000, p?.requirements.budget);
  const balanced = p?.packages.find((x: any) => x.tier === "balanced");
  check("balanced package fits the budget after contingency", balanced && balanced.total <= p.netBudget, balanced?.total);
  check("package totals equal the sum of components", p?.packages.every((pk: any) => pk.total === pk.items.reduce((s: number, i: any) => s + i.components.reduce((a: number, c: any) => a + c.lineTotal, 0), 0)));
  check("catering quantity includes a buffer", balanced?.items.find((i: any) => i.category === "catering")?.components[0].quantity >= 210);

  console.log("\nConversational modification and versions");
  const mod = await org.stream(`/api/events/${eventId}/modify`, { instruction: "Make it 250 students and add a photographer" });
  check("modification creates version 2", mod.complete?.version === 2, mod.error);
  check("guest count updated to 250", mod.complete?.plan.requirements.guestCount === 250);
  check("photography added", mod.complete?.plan.requirements.services.includes("photography"));
  check("diff reports a cost change", typeof mod.complete?.diff?.delta === "number");
  const noChange = await org.stream(`/api/events/${eventId}/modify`, { instruction: "hello there" });
  check("message without a change is rejected politely", noChange.error?.status === 422);
  check("restore previous version", (await org.json(`/api/events/${eventId}/restore`, { method: "POST", json: { version: 1 } })).body.version === 3);

  console.log("\nPackage → cart → checkout");
  check("select balanced package adds items to cart", (await org.json(`/api/events/${eventId}/select-package`, { method: "POST", json: { tier: "balanced" } })).body.cartCount > 0);
  const cart = await org.json("/api/cart");
  check("cart has no availability issues", cart.body.issues.length === 0, cart.body.issues);
  check("declined payment is reported", (await org.json("/api/checkout", { method: "POST", json: { method: "upi", upiId: "fail@upi", contactName: "Priya Sharma", contactPhone: "+91 98765 43210" } })).status === 402);
  const paid = await org.json("/api/checkout", { method: "POST", json: { method: "upi", upiId: "priya@okhdfc", contactName: "Priya Sharma", contactPhone: "+91 98765 43210" } });
  check("simulated UPI payment books the event", paid.status === 201 && paid.body.paymentRef?.startsWith("DEMO-UPI"), paid.body);

  console.log("\nVendor cancellation → Monitoring Agent → approval");
  const cancel = await org.stream(`/api/events/${eventId}/simulate-cancellation`, { category: "catering" });
  check("monitoring proposes a replacement", cancel.complete?.approvalsCreated?.length === 1, cancel.error);
  const notes = await org.json("/api/notifications?limit=5");
  check("organizer is notified to approve", notes.body.items.some((n: any) => n.type === "approval_required"));
  const approve = await org.json(`/api/approvals/${cancel.complete?.approvalsCreated?.[0]}`, { method: "POST", json: { decision: "approve" } });
  check("approval books the replacement", approve.body.status === "approved", approve.body);
  check("approving twice is refused", (await org.json(`/api/approvals/${cancel.complete?.approvalsCreated?.[0]}`, { method: "POST", json: { decision: "approve" } })).status === 409);

  console.log("\nQuotation analysis and negotiation");
  const pdf = await org.req(`/api/quotations/sample?eventId=${eventId}`);
  check("sample quotation PDF downloads", pdf.headers.get("content-type") === "application/pdf");
  const fd = new FormData();
  fd.append("file", new Blob([await pdf.arrayBuffer()], { type: "application/pdf" }), "quote.pdf");
  const analysed = await org.json(`/api/events/${eventId}/quotations`, { method: "POST", body: fd });
  const titles: string[] = analysed.body.analysis?.findings.map((f: any) => f.title) ?? [];
  check("arithmetic error detected", titles.some((t) => t.startsWith("Arithmetic error")), titles);
  check("total mismatch detected", titles.some((t) => t.startsWith("Total does not match")));
  check("hidden charges detected", titles.filter((t) => t.startsWith("Additional charge")).length >= 2);
  const counter = await org.json(`/api/quotations/${analysed.body.id}`, { method: "POST", json: { action: "counter", amount: analysed.body.analysis.recommendedCounter, message: "Dear team, based on comparable listings we can confirm at this amount." } });
  check("counteroffer gets a response", ["accepted", "vendor_countered"].includes(counter.body.status), counter.body);

  console.log("\nGuests, invitation, QR attendance, expenses");
  check("add guest", (await org.json(`/api/events/${eventId}/guests`, { method: "POST", json: { action: "add", name: "Rohit Pawar", email: "rohit@example.com" } })).status === 201);
  check("import guest list", (await org.json(`/api/events/${eventId}/guests`, { method: "POST", json: { action: "import", csv: "Neha Joshi, neha@example.com\nAmit Kale, amit@example.com, 9822012345, Faculty" } })).body.imported === 2);
  const guests = await org.json(`/api/events/${eventId}/guests`);
  const token = guests.body.guests[0].qr_token;
  check("public RSVP works with the guest token", (await anon.json(`/api/rsvp/${token}`, { method: "POST", json: { rsvp: "yes", plusOnes: 1, dietary: "veg" } })).status === 200);
  check("QR check in", (await org.json(`/api/events/${eventId}/checkin`, { method: "POST", json: { token } })).body.already === false);
  check("second scan is recognised", (await org.json(`/api/events/${eventId}/checkin`, { method: "POST", json: { token } })).body.already === true);
  check("unknown QR is rejected", (await org.json(`/api/events/${eventId}/checkin`, { method: "POST", json: { token: "EP-NOTREAL00" } })).status === 404);
  check("QR image renders", (await anon.req(`/api/qr?text=${token}`)).headers.get("content-type") === "image/png");
  check("invitation copy generates", !!(await org.json(`/api/events/${eventId}/invitation`, { method: "POST", json: { action: "generate", tone: "warm", host: "Student council" } })).body.headline);
  const a = (await org.json(`/api/events/${eventId}/expenses`, { method: "POST", json: { action: "participant", name: "Asha" } })).body;
  const b = (await org.json(`/api/events/${eventId}/expenses`, { method: "POST", json: { action: "participant", name: "Bilal" } })).body;
  const [pa, pb] = b.participants;
  const exp = await org.json(`/api/events/${eventId}/expenses`, { method: "POST", json: { action: "expense", title: "Printing", amount: 1001, paidBy: pa.id, splitType: "equal", splits: { [pa.id]: 1, [pb.id]: 1 } } });
  check("expense splits and suggests one transfer of ₹500", exp.body.suggested.length === 1 && exp.body.suggested[0].amount === 500, exp.body.suggested);
  void a;

  console.log("\nVendor dashboard actions");
  const listings = await vendor.json("/api/vendor/listings", { method: "POST", json: { title: "Mini high tea box", description: "Sandwich, cookie and chai for small meetings", kind: "package", price: 99, unit: "plate", minQty: 20 } });
  check("vendor publishes a listing", listings.status === 201);
  check("vendor cannot edit another vendor's listing", (await vendor.json("/api/vendor/listings/1", { method: "PATCH", json: { price: 1 } })).status === 404);
  check("vendor blocks a date", (await vendor.json("/api/vendor/blackouts", { method: "POST", json: { action: "add", date: "2030-01-01", reason: "Family function" } })).status === 201);

  console.log("\nAssistant and MCP");
  const chat = await org.json("/api/assistant", { method: "POST", json: { message: "What's my budget status?", eventId, language: "en" } });
  check("assistant answers with tool calls", chat.status === 200 && chat.body.toolCalls.length > 0, chat.body);
  const hindi = await org.json("/api/assistant", { method: "POST", json: { message: "सस्ते catering विकल्प दिखाओ", eventId, language: "hi" } });
  check("assistant handles a Hindi request", hindi.status === 200 && hindi.body.reply.length > 10);
  const tok = (await org.json("/api/settings", { method: "POST", json: { action: "mcp_token" } })).body.token;
  const mcp = async (method: string, params?: unknown) => (await anon.json("/api/mcp", { method: "POST", headers: { Authorization: `Bearer ${tok}` }, json: { jsonrpc: "2.0", id: 1, method, params } })).body;
  check("MCP initialize", (await mcp("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "smoke", version: "1" } })).result?.serverInfo?.name === "eventpilot-ai");
  check("MCP lists 13 tools", (await mcp("tools/list")).result?.tools?.length === 13);
  const called = await mcp("tools/call", { name: "search_vendors", arguments: { category: "catering", city: "Pune", limit: 3 } });
  check("MCP tool call returns vendors", called.result?.structuredContent?.count === 3, called);
  check("MCP rejects missing token", (await anon.json("/api/mcp", { method: "POST", json: { jsonrpc: "2.0", id: 1, method: "tools/list" } })).status === 401);

  console.log("\nPages render");
  for (const path of ["/", "/dashboard", "/planner", `/events/${eventId}`, `/events/${eventId}/packages`, `/events/${eventId}/budget`, `/events/${eventId}/quotations`, `/events/${eventId}/guests`, `/events/${eventId}/invitation`, `/events/${eventId}/attendance`, `/events/${eventId}/expenses`, "/marketplace", "/rentals", "/vendors/annapurna-caterers", "/listings/1", "/compare?ids=8,9", "/cart", "/calendar", "/notifications", "/assistant", "/settings", `/rsvp/${token}`]) {
    check(`GET ${path}`, (await org.req(path)).status === 200);
  }
  check("vendor dashboard renders", (await vendor.req("/vendor")).status === 200);
  check("other organizers' events are hidden", (await vendor.json(`/api/events/${eventId}/guests`)).status === 403);

  console.log(`\n${passed} passed, ${failures.length} failed`);
  if (failures.length) { console.log("Failed:", failures.join("; ")); process.exit(1); }
}

main().catch((e) => { console.error(e); process.exit(1); });
