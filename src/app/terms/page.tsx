import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/AppShell";

export const metadata: Metadata = { title: "Terms of use" };

export default function Terms() {
  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-12">
      <Link href="/"><Logo dark /></Link>
      <h1 className="heading-4 mt-10 text-plum-950">Terms of use</h1>
      <div className="mt-6 space-y-4 body-6 text-plum-900">
        <p>EventPilot AI is provided as a demonstration of AI assisted event planning. All vendors, listings, reviews, prices and payments in demonstration mode are fictional and no real bookings or charges are made.</p>
        <p>AI generated recommendations are calculated from the data in the marketplace. Review packages, quotations and schedules before acting on them.</p>
        <p>Vendors are responsible for keeping prices, stock and availability accurate. Organizers approve every replacement before it is booked.</p>
        <p>Do not upload documents containing information you are not allowed to share.</p>
      </div>
      <Link href="/" className="mt-10 inline-block button-sm text-plum-700 underline">Back to home</Link>
    </main>
  );
}
