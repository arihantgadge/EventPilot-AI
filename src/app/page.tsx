import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Buildings, CalendarCheck, CookingPot, Handshake, Palette, Binoculars, SpeakerHifi, Translate, Wallet } from "@phosphor-icons/react/dist/ssr";
import { LandingNav, TaglineReveal } from "@/components/landing/LandingClient";
import { Logo } from "@/components/AppShell";
import { EventImage, Reveal } from "@/components/ui/client";
import { getCurrentUser } from "@/lib/auth";
import { get } from "@/lib/db";
import { ensureDemoEvents } from "@/lib/db/seed";
import { formatINR } from "@/lib/format";
import { latestVersion } from "@/lib/repo/events";
import { CATEGORY_LABELS } from "@/lib/types";

export const metadata: Metadata = {
  title: "EventPilot AI: plan your whole event from one sentence",
  description: "Describe your event once. Eight AI agents compare real venues, caterers, decorators and rentals, fit them to your budget and return bookable packages.",
};
export const dynamic = "force-dynamic";

const FAQ: [string, string][] = [
  ["What can I type into the planner?", "Anything you would tell a friend who plans events: the occasion, guest count, city, date, budget and services. For example: a farewell for 200 students in Pune within ₹50,000 next Saturday with veg catering, decor, venue, lights and sound. Missing details are assumed and shown to you."],
  ["How does it stay within my budget?", "The Budget Agent holds back a contingency reserve, then tests every combination of shortlisted vendors and picks the highest quality package that fits. You also see a cheaper Essential package and a Premium one that may exceed the budget."],
  ["Are the prices real?", "In demonstration mode the vendors and prices are fictional Indian businesses, but every total is calculated from listing prices, quantities and stock in the database. Nothing is hardcoded."],
  ["What happens if a vendor cancels?", "The Monitoring Agent notices, asks the right sourcing agent for alternatives available on your date, picks the best one your remaining budget allows, explains the cost impact and waits for your approval before booking."],
  ["Can I change requirements later?", "Yes. Type a change like \"make it 250 guests\" or \"add a photographer\". Only the affected agents recalculate, a new version is saved and the previous versions stay in history."],
  ["Do I need an API key?", "No. Without credentials the app runs in a clearly labelled demonstration mode with built in parsers. With Claude connected on the server, requests, summaries, negotiation drafts and PDF quotations are handled by the model."],
  ["Which languages are supported?", "Requests in English, Hinglish, Hindi and Marathi. The assistant can reply in any of the three."],
  ["How do payments work?", "Checkout simulates UPI, card and net banking so you can experience the full booking flow. Rental deposits are shown separately and are not counted against your budget."],
];

export default async function Landing() {
  await ensureDemoEvents();
  const user = await getCurrentUser();
  const counts = get<{ v: number; l: number; c: number }>("SELECT (SELECT COUNT(*) FROM vendors) AS v, (SELECT COUNT(*) FROM listings WHERE active = 1) AS l, (SELECT COUNT(DISTINCT city) FROM vendors) AS c")!;
  const demo = get<{ id: number }>("SELECT e.id FROM events e JOIN users u ON u.id = e.organizer_id WHERE u.email = 'demo@eventpilot.ai' ORDER BY e.id LIMIT 1");
  const plan = demo ? latestVersion(demo.id)?.plan : null;
  const pkg = plan?.packages.find((p) => p.tier === plan.recommendedTier);
  const cta = user ? "/planner" : "/register";

  return (
    <div className="bg-ivory-100">
      <LandingNav signedIn={!!user} />
      <main id="main">
        {/* Hero */}
        <section className="relative overflow-hidden bg-plum-950 px-4 pb-24 pt-36 text-ivory-50 md:pt-44">
          <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-2">
            <div>
              <p className="caption-3 uppercase tracking-[0.25em] text-marigold-400">AI event planning for India</p>
              <h1 className="heading-1 mt-4 max-w-[680px] bg-[linear-gradient(90deg,#ffffff_0%,#9b9b9b_100%)] bg-clip-text text-transparent">
                Plan your whole event<br />from one sentence
              </h1>
              <p className="body-3 mt-6 max-w-[680px] text-plum-200">Tell EventPilot who, where, when and your budget. Eight AI agents compare real venues, caterers, decorators and rentals, then hand you three bookable packages that fit.</p>
              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Link href={cta} className="inline-flex items-center gap-2 rounded-xl bg-marigold-500 px-6 py-3 button-lg text-plum-950 shadow-lg transition-[background-color,transform] duration-300 ease-expo hover:bg-marigold-400 active:scale-[0.98]">Plan my event free <ArrowRight size={20} weight="bold" /></Link>
                <Link href="/login" className="body-5 text-plum-200 underline decoration-plum-500 underline-offset-4 hover:text-ivory-50">or open the live demo</Link>
              </div>
              <p className="caption-2 mt-6 text-plum-300">Demo catalogue: {counts.v} vendors, {counts.l} listings across {counts.c} cities · free to plan, pay vendors only when you book</p>
            </div>
            <div className="relative">
              <EventImage src="https://images.unsplash.com/photo-1517457373958-b7bdd4587205?w=1400&q=70&auto=format&fit=crop" alt="Students celebrating under string lights at an evening farewell" className="aspect-[4/3] w-full rounded-3xl" />
              {pkg && plan && (
                <div className="absolute -bottom-10 left-4 right-4 rounded-2xl border border-plum-700 bg-plum-900/95 p-4 shadow-2xl backdrop-blur md:left-auto md:right-6 md:w-96">
                  <p className="caption-3 uppercase tracking-wide text-marigold-400">Real output from the demo planner</p>
                  <p className="title-3 mt-1 text-ivory-50">{plan.requirements.guestCount} guest farewell in {plan.requirements.city}</p>
                  <ul className="mt-3 space-y-1">{pkg.items.map((i) => <li key={i.category} className="flex justify-between gap-3 caption-2 text-plum-100"><span>{CATEGORY_LABELS[i.category]}: {i.vendorName}</span><span className="tabular">{formatINR(i.cost)}</span></li>)}</ul>
                  <p className="mt-3 flex justify-between border-t border-plum-700 pt-2 body-4 text-ivory-50"><span>Total of {formatINR(plan.requirements.budget)} budget</span><span className="tabular text-marigold-400">{formatINR(pkg.total)}</span></p>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Benefits */}
        <section id="features" className="scroll-mt-24 px-4 py-24">
          <div className="mx-auto max-w-7xl">
            <Reveal><h2 className="heading-3 max-w-[680px] text-plum-950">A planning team that works in seconds and shows its maths</h2></Reveal>
            <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {[
                { icon: Wallet, title: "Stays inside your budget", body: "A contingency is held back, then every combination of shortlisted vendors is tested to find the best package that fits.", proof: pkg && plan ? `Demo farewell: ${formatINR(pkg.total)} of ${formatINR(plan.requirements.budget)}, quality ${pkg.quality}/100` : null },
                { icon: Handshake, title: "Negotiates with numbers", body: "Every quote is benchmarked against the city median and a counteroffer is drafted with the exact saving.", proof: plan?.negotiation.length ? `${plan.negotiation.length} counteroffers found, up to ${formatINR(plan.negotiation.reduce((s, n) => s + n.potentialSaving, 0))}` : null },
                { icon: SpeakerHifi, title: "Rent instead of buying", body: "Speakers, microphones, lights, projectors and chairs sized to your guest count, with refundable deposits.", proof: "Stock is checked against every booking on your date" },
                { icon: Binoculars, title: "Keeps watching after you book", body: "If a vendor cancels, a replacement is found, costed and held for your approval within seconds.", proof: "Try it: Simulate vendor cancellation on the demo event" },
                { icon: CalendarCheck, title: "Catches timing problems", body: "Setup times, venue access windows, curfews and late dinners are checked before they become surprises.", proof: plan ? `${plan.schedule.tasks.length} tasks scheduled for the demo farewell` : null },
                { icon: Translate, title: "Speaks your language", body: "Plan in English, Hinglish, Hindi or Marathi. The assistant replies in the language you choose.", proof: "पुढच्या रविवारी पुण्यात 80 पाहुण्यांसाठी साखरपुडा…" },
              ].map(({ icon: Icon, title, body, proof }, i) => (
                <Reveal key={title} delay={i * 60}>
                  <div className="h-full rounded-2xl border border-line bg-ivory-50 p-6">
                    <span className="flex size-11 items-center justify-center rounded-xl bg-plum-800 text-marigold-400"><Icon size={22} weight="fill" /></span>
                    <h3 className="title-2 mt-4 text-plum-950">{title}</h3>
                    <p className="body-6 mt-2 text-muted">{body}</p>
                    {proof && <p className="caption-1 mt-4 rounded-lg bg-marigold-100 px-3 py-2 text-marigold-700">{proof}</p>}
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="scroll-mt-24 bg-plum-900 px-4 py-24 text-ivory-50">
          <div className="mx-auto max-w-7xl">
            <Reveal><h2 className="heading-3 max-w-[680px]">Three steps from idea to booked</h2></Reveal>
            <div className="mt-12 grid gap-6 md:grid-cols-3">
              {[
                ["1", "Describe it once", "One sentence with the occasion, guests, city, date, budget and services. Anything missing is assumed and shown."],
                ["2", "Eight agents compare", "Venue, catering, decoration and rental agents shortlist in parallel. Budget, negotiation, scheduling and monitoring agents finish the plan."],
                ["3", "Approve and book", "Pick Essential, Balanced or Premium, check out in one cart, then manage guests, invitations, QR check in and shared expenses."],
              ].map(([n, t, b], i) => (
                <Reveal key={n} delay={i * 80}>
                  <div className="h-full rounded-2xl border border-plum-700 bg-plum-950/40 p-6">
                    <span className="heading-5 text-marigold-400">{n}</span>
                    <h3 className="title-2 mt-3">{t}</h3>
                    <p className="body-6 mt-2 text-plum-200">{b}</p>
                  </div>
                </Reveal>
              ))}
            </div>
            <Reveal>
              <div className="mt-12 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[[Wallet, "Budget"], [Buildings, "Venue"], [CookingPot, "Catering"], [Palette, "Decoration"], [SpeakerHifi, "Rental"], [Handshake, "Negotiation"], [CalendarCheck, "Scheduling"], [Binoculars, "Monitoring"]].map(([Icon, name]) => {
                  const I = Icon as typeof Wallet;
                  return <div key={name as string} className="flex items-center gap-3 rounded-xl bg-plum-800 px-4 py-3"><I size={20} weight="fill" className="text-marigold-400" /><span className="title-4">{name as string} Agent</span></div>;
                })}
              </div>
            </Reveal>
          </div>
        </section>

        {/* Tagline reveal */}
        <section className="px-4 py-32">
          <TaglineReveal lines={["One sentence in.", "A bookable event out,", "inside your budget."]} />
        </section>

        {/* FAQ */}
        <section id="faq" className="scroll-mt-24 px-4 pb-24">
          <div className="mx-auto max-w-3xl">
            <Reveal><h2 className="heading-3 text-plum-950">Questions organizers ask</h2></Reveal>
            <div className="mt-8 divide-y divide-line rounded-2xl border border-line bg-ivory-50">
              {FAQ.map(([q, a]) => (
                <details key={q} className="group px-6 py-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 title-3 text-plum-950">{q}<span className="text-plum-500 transition-transform duration-300 ease-expo group-open:rotate-45" aria-hidden="true">+</span></summary>
                  <p className="body-6 mt-3 text-muted">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="px-4 pb-24">
          <div className="mx-auto max-w-5xl rounded-3xl bg-plum-950 px-6 py-16 text-center text-ivory-50 md:px-16">
            <h2 className="heading-3 mx-auto max-w-[680px]">Your next event, planned before your chai gets cold</h2>
            <p className="body-6 mx-auto mt-4 max-w-[560px] text-plum-200">Free to plan. Pay vendors only when you book. Demonstration mode works without any API key.</p>
            <Link href={cta} className="mt-8 inline-flex items-center gap-2 rounded-xl bg-marigold-500 px-6 py-3 button-lg text-plum-950 transition-colors duration-300 ease-expo hover:bg-marigold-400">Plan my event free <ArrowRight size={20} weight="bold" /></Link>
          </div>
        </section>
      </main>
      <footer className="border-t border-line px-4 py-10">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <Logo dark />
          <nav aria-label="Footer" className="flex flex-wrap gap-4 caption-2 text-muted">
            <Link href="/privacy" className="hover:text-plum-900">Privacy policy</Link>
            <Link href="/terms" className="hover:text-plum-900">Terms of use</Link>
            <Link href="/login" className="hover:text-plum-900">Sign in</Link>
            <a href="#main" className="hover:text-plum-900">Back to top</a>
          </nav>
          <p className="caption-5 text-muted">Demonstration product. Vendors and prices are fictional.</p>
        </div>
      </footer>
    </div>
  );
}
