import Link from "next/link";
import { Logo } from "@/components/AppShell";
import { EventImage } from "@/components/ui/client";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-plum-900 lg:block">
        <EventImage src="https://images.unsplash.com/photo-1517457373958-b7bdd4587205?w=1400&q=70&auto=format&fit=crop" alt="Guests celebrating under string lights at an evening party" className="absolute inset-0 h-full w-full opacity-60" />
        <div className="absolute inset-0 bg-plum-950/40" />
        <div className="relative flex h-full flex-col justify-between p-12 text-ivory-50">
          <Link href="/"><Logo /></Link>
          <div>
            <p className="heading-4 max-w-md">One sentence in. A bookable event out.</p>
            <p className="body-6 mt-3 max-w-md text-plum-100">Eight agents compare venues, menus, decor and rentals, then fit everything to your budget.</p>
          </div>
        </div>
      </div>
      <main id="main" className="flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md">
          <Link href="/" className="mb-8 inline-block lg:hidden"><Logo dark /></Link>
          {children}
        </div>
      </main>
    </div>
  );
}
