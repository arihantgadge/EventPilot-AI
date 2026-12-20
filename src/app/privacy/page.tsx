import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/AppShell";

export const metadata: Metadata = { title: "Privacy policy" };

export default function Privacy() {
  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-12">
      <Link href="/"><Logo dark /></Link>
      <h1 className="heading-4 mt-10 text-plum-950">Privacy policy</h1>
      <div className="mt-6 space-y-4 body-6 text-plum-900">
        <p>EventPilot AI is a demonstration product. Vendors, prices and payments in demonstration mode are fictional.</p>
        <p><strong className="font-semibold">What we store.</strong> Your account details, event requirements, plans, guest lists, expenses and messages to the assistant are stored in the application database on the server you run.</p>
        <p><strong className="font-semibold">AI processing.</strong> When Claude is connected, event requirements, plan facts and uploaded quotations are sent to Anthropic's API to generate results. API credentials stay on the server and are never sent to your browser. In demonstration mode nothing leaves the server.</p>
        <p><strong className="font-semibold">Guests.</strong> Guests reach their invitation through a private link. The link token is their only credential; share it only with the guest.</p>
        <p><strong className="font-semibold">Cookies.</strong> One essential, http only session cookie keeps you signed in. No advertising or tracking cookies are used.</p>
        <p><strong className="font-semibold">Deletion.</strong> Delete the database file in the data folder to remove all stored information.</p>
      </div>
      <Link href="/" className="mt-10 inline-block button-sm text-plum-700 underline">Back to home</Link>
    </main>
  );
}
