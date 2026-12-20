import { get, run, tx } from "./index";
import { hashPassword } from "../auth-core";
import { slugify } from "../format";
import { addDays, nextWeekday, today } from "../dates";
import { DEMO_GUESTS, IMAGES, img, REVIEW_SNIPPETS, VENDORS } from "./seed-data";

export const DEMO_ORGANIZER = { email: "demo@eventpilot.ai", password: "demo1234", name: "Priya Sharma" };
export const DEMO_VENDOR = { email: "vendor@eventpilot.ai", password: "vendor1234", name: "Suresh Kulkarni" };

/** Synchronous catalogue seed: users, vendors, listings, reviews. Runs once on first database open. */
export function seedDatabase() {
  tx(() => {
    const organizerId = run("INSERT INTO users (name, email, password_hash, role, phone, city) VALUES (?, ?, ?, 'organizer', ?, 'Pune')",
      DEMO_ORGANIZER.name, DEMO_ORGANIZER.email, hashPassword(DEMO_ORGANIZER.password), "+91 98765 43210").lastId;
    const vendorUserId = run("INSERT INTO users (name, email, password_hash, role, phone, city) VALUES (?, ?, ?, 'vendor', ?, 'Pune')",
      DEMO_VENDOR.name, DEMO_VENDOR.email, hashPassword(DEMO_VENDOR.password), "+91 98230 11457").lastId;
    const historyUserId = run("INSERT INTO users (name, email, password_hash, role, city) VALUES ('Rahul Verma', 'rahul@example.in', ?, 'organizer', 'Pune')",
      hashPassword(`locked-${Math.random()}`)).lastId;

    let reviewIdx = 0;
    for (const v of VENDORS) {
      const vendorId = run(
        `INSERT INTO vendors (user_id, name, slug, category, city, area, rating, reviews_count, reliability, response_hours, negotiation_flex, description, image, established, phone, tags)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        v.name === "Annapurna Caterers" ? vendorUserId : null, v.name, slugify(v.name), v.category, v.city, v.area, v.rating, v.reviews,
        v.reliability, v.responseHours, v.flex, v.description, img(IMAGES[v.image]), v.established, v.phone, JSON.stringify(v.tags),
      ).lastId;
      for (const l of v.listings) {
        const stock = l.stock ?? (v.category === "photography" ? 2 : null);
        run(
          `INSERT INTO listings (vendor_id, category, kind, title, description, price, unit, min_qty, capacity_min, capacity_max, stock, deposit, attributes, image)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          vendorId, l.category ?? v.category, l.kind, l.title, l.description, l.price, l.unit, l.minQty ?? 1, l.capacity?.[0] ?? null, l.capacity?.[1] ?? null,
          stock, l.deposit ?? 0, JSON.stringify(l.attributes), img(IMAGES[l.image], 700),
        );
      }
      for (let i = 0; i < 3; i++) {
        const r = REVIEW_SNIPPETS[(reviewIdx + i) % REVIEW_SNIPPETS.length];
        run("INSERT INTO reviews (vendor_id, author, rating, body, event_type, created_at) VALUES (?, ?, ?, ?, ?, ?)",
          vendorId, r.author, r.rating, r.body, r.type, addDays(today(), -(9 + reviewIdx * 3 + i * 11)));
      }
      reviewIdx++;
    }

    // Recent price movements the Monitoring Agent can report.
    const movePrice = (title: string, newPrice: number) => {
      const l = get<{ id: number; price: number }>("SELECT id, price FROM listings WHERE title = ?", title);
      if (!l) return;
      run("INSERT INTO price_history (listing_id, old_price, new_price, changed_at) VALUES (?, ?, ?, datetime('now', '-6 days'))", l.id, Math.round(l.price * 0.94), l.price);
      if (newPrice !== l.price) run("UPDATE listings SET price = ? WHERE id = ?", newPrice, l.id);
    };
    movePrice("Bollywood night theme", 9800);
    movePrice("QSC K12.2 speaker pair", 2300);

    // A blackout date to show availability filtering in the marketplace.
    const rooftop = get<{ id: number }>("SELECT id FROM vendors WHERE slug = 'riverstone-rooftop'");
    if (rooftop) run("INSERT INTO blackout_dates (vendor_id, date, reason) VALUES (?, ?, 'Private booking')", rooftop.id, nextWeekday("saturday"));

    // Past completed business for the vendor dashboard.
    const annapurna = get<{ id: number }>("SELECT id FROM vendors WHERE slug = 'annapurna-caterers'")!;
    const thali = get<{ id: number; price: number; title: string }>("SELECT id, price, title FROM listings WHERE vendor_id = ? ORDER BY price LIMIT 1", annapurna.id)!;
    const buffet = get<{ id: number; price: number; title: string }>("SELECT id, price, title FROM listings WHERE vendor_id = ? ORDER BY price LIMIT 1 OFFSET 1", annapurna.id)!;
    const past: [number, { id: number; price: number; title: string }, number][] = [[-62, buffet, 180], [-41, thali, 240], [-23, buffet, 120], [-9, thali, 310]];
    for (const [days, listing, qty] of past) {
      const total = listing.price * qty;
      const orderId = run("INSERT INTO orders (user_id, subtotal, total, payment_method, payment_ref, status, created_at) VALUES (?, ?, ?, 'upi', ?, 'paid', ?)",
        historyUserId, total, total, `DEMO-UPI-HIST${Math.abs(days)}`, `${addDays(today(), days - 12)} 11:00:00`).lastId;
      run(`INSERT INTO order_items (order_id, listing_id, vendor_id, category, title, quantity, unit_price, line_total, date, status, created_at)
           VALUES (?, ?, ?, 'catering', ?, ?, ?, ?, ?, 'completed', ?)`,
        orderId, listing.id, annapurna.id, listing.title, qty, listing.price, total, addDays(today(), days), `${addDays(today(), days - 12)} 11:00:00`);
    }

    run("INSERT INTO notifications (user_id, type, title, body, link) VALUES (?, 'system', 'Welcome to EventPilot AI', 'Describe any event in one sentence on the AI planner and eight agents will build bookable packages from live vendor data.', '/planner')", organizerId);
    run("INSERT INTO notifications (user_id, type, title, body, link) VALUES (?, 'system', 'Your vendor dashboard is live', 'Update prices, stock and blackout dates. Organizers see changes instantly.', '/vendor')", vendorUserId);
    run("INSERT INTO meta (key, value) VALUES ('seeded', datetime('now'))");
  });
}

const g = globalThis as unknown as { __epDemoSeeding?: Promise<void> };

/**
 * Creates the demonstration events by running the real orchestrator and checkout flow,
 * so every number on the dashboards comes from the same calculations users trigger.
 */
export function ensureDemoEvents(): Promise<void> {
  if (get<{ value: string }>("SELECT value FROM meta WHERE key = 'demo_events'")) return Promise.resolve();
  g.__epDemoSeeding ??= seedDemoEvents().finally(() => { g.__epDemoSeeding = undefined; });
  return g.__epDemoSeeding;
}

async function seedDemoEvents() {
  if (get<{ value: string }>("SELECT value FROM meta WHERE key = 'demo_events'")) return;
  const { planEvent } = await import("../agents/orchestrator");
  const { addPackageToCart } = await import("../repo/cart");
  const { checkout } = await import("../repo/bookings");
  const { addGuests } = await import("../repo/guests");
  const { parseEventRequest } = await import("../ai/demo-parser");

  const user = get<{ id: number }>("SELECT id FROM users WHERE email = ?", DEMO_ORGANIZER.email);
  if (!user) return;

  // 1. Booked farewell (used for the cancellation demo)
  const farewellDate = nextWeekday("saturday", addDays(today(), 14));
  const parsed = parseEventRequest("Organize a farewell party for 200 students in Pune within ₹50,000, including vegetarian catering, decoration, a venue, lighting and a sound system.", { city: "Pune" });
  const farewellReq = { ...parsed.requirements, title: "MBA batch farewell 2026", date: farewellDate, theme: null };
  const farewell = await planEvent({ userId: user.id, requirements: farewellReq, prompt: "Organize a farewell party for 200 students in Pune within ₹50,000, including vegetarian catering, decoration, a venue, lighting and a sound system." });
  const pkg = farewell.plan.packages.find((p) => p.tier === farewell.plan.recommendedTier);
  if (pkg) {
    run("UPDATE events SET selected_tier = ? WHERE id = ?", pkg.tier, farewell.eventId);
    addPackageToCart(user.id, farewell.eventId, pkg.items.flatMap((i) => i.components.map((c) => ({ listingId: c.listingId, quantity: c.quantity, days: c.days }))));
    checkout(user.id, { method: "upi", upiId: "priya@okhdfc", contactName: DEMO_ORGANIZER.name, contactPhone: "+91 98765 43210" });
    for (const n of farewell.plan.negotiation.slice(0, 2)) {
      run(`INSERT INTO quotations (event_id, vendor_id, listing_id, vendor_name, category, amount, line_items, status, source)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'received', 'marketplace')`,
        farewell.eventId, n.vendorId, n.listingId, n.vendorName, n.category, n.currentPrice * n.quantity,
        JSON.stringify([{ description: n.vendorName, quantity: n.quantity, rate: n.currentPrice, amount: n.currentPrice * n.quantity }]));
    }
  }
  const groups = ["Section A", "Section B", "Faculty"];
  const rsvps: ("yes" | "no" | "maybe" | "pending")[] = ["yes", "yes", "yes", "maybe", "yes", "pending", "yes", "no"];
  const ids = addGuests(farewell.eventId, DEMO_GUESTS.map((name, i) => ({
    name, email: `${name.split(" ")[0].toLowerCase()}.${name.split(" ")[1].toLowerCase()}@mitpune.edu.in`,
    phone: `+91 9${String(812345670 + i * 7919).slice(0, 9)}`, group: groups[i % 3], dietary: i % 7 === 3 ? "jain" : "veg", plusOnes: i % 3 === 2 ? 1 : 0,
  })));
  ids.forEach((id, i) => run("UPDATE guests SET rsvp = ?, invited_at = datetime('now', '-2 days') WHERE id = ?", rsvps[i % rsvps.length], id));
  run("INSERT INTO invitations (event_id, template, headline, message, host_line, dress_code) VALUES (?, 'marigold', 'One last evening together', ?, 'Hosted by the MBA Student Council', 'Ethnic or smart casual')",
    farewell.eventId, `Two years of case studies, canteen chai and late night submissions. Join us on ${farewellDate} in Pune to celebrate the batch.`);
  const people = ["Priya Sharma", "Aarav Kulkarni", "Ishita Deshmukh", "Kabir Gokhale"].map((name) =>
    run("INSERT INTO expense_participants (event_id, name, upi) VALUES (?, ?, ?)", farewell.eventId, name, `${name.split(" ")[0].toLowerCase()}@okaxis`).lastId);
  const expenses: [string, number, number, "equal" | "shares", Record<string, number>][] = [
    ["Printing for memory wall", 1840, people[1], "equal", {}],
    ["Trophies and mementos", 3260, people[0], "equal", {}],
    ["Cake for faculty", 1450, people[2], "shares", { [people[0]]: 1, [people[1]]: 1, [people[2]]: 2, [people[3]]: 0 }],
  ];
  for (const [title, amount, paidBy, type, splits] of expenses) {
    run("INSERT INTO expenses (event_id, title, amount, paid_by, split_type, splits) VALUES (?, ?, ?, ?, ?, ?)", farewell.eventId, title, amount, paidBy, type,
      JSON.stringify(type === "equal" ? Object.fromEntries(people.map((p) => [p, 1])) : splits));
  }

  // 2. Planned birthday (not booked yet)
  const bday = parseEventRequest("Birthday party for 60 guests in Pune, budget 60k, with venue, catering, decoration and a photographer, pastel theme, 7 pm", { city: "Pune" });
  await planEvent({ userId: user.id, requirements: { ...bday.requirements, title: "Ananya's 30th birthday", date: nextWeekday("sunday", addDays(today(), 30)) }, prompt: "Birthday party for 60 guests in Pune, budget 45k, pastel theme" });

  // 3. Corporate dinner in Bengaluru
  const corp = parseEventRequest("Corporate team dinner for 150 employees in Bengaluru with a budget of 2.5 lakh, veg food, venue, decoration, sound and projector", { city: "Bengaluru" });
  await planEvent({ userId: user.id, requirements: { ...corp.requirements, title: "Q4 product launch dinner", date: nextWeekday("friday", addDays(today(), 40)), startTime: "18:30" }, prompt: "Corporate team dinner for 150 employees in Bengaluru" });

  run("INSERT INTO meta (key, value) VALUES ('demo_events', datetime('now')) ON CONFLICT(key) DO NOTHING");
}
