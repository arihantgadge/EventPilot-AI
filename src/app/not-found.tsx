import Link from "next/link";
import { Logo } from "@/components/AppShell";

export default function NotFound() {
  return (
    <main id="main" className="flex min-h-dvh flex-col items-center justify-center bg-plum-900 px-4 text-center text-ivory-50">
      <Logo />
      <p className="heading-1 mt-10 text-marigold-500">404</p>
      <h1 className="heading-5 mt-4">This page left the party early</h1>
      <p className="body-6 mt-2 max-w-md text-plum-200">The link may be old or the event may belong to another account.</p>
      <div className="mt-8 flex gap-2">
        <Link href="/dashboard" className="rounded-xl bg-marigold-500 px-3 py-2 button-md text-plum-950 transition-colors duration-300 hover:bg-marigold-400">Go to dashboard</Link>
        <Link href="/" className="rounded-xl border border-plum-600 px-3 py-2 button-md text-ivory-50 transition-colors duration-300 hover:bg-plum-800">Home</Link>
      </div>
    </main>
  );
}
