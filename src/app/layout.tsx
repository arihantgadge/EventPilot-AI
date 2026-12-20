import type { Metadata, Viewport } from "next";
import { Manrope } from "next/font/google";
import { ToastProvider } from "@/components/ui/Toast";
import "./globals.css";

const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap", weight: ["400", "500", "600", "700"] });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: { default: "EventPilot AI: plan a complete event from one sentence", template: "%s · EventPilot AI" },
  description: "Describe your event once. Eight AI agents compare real vendors, fit your budget and return bookable packages for venues, catering, decor, rentals and more.",
  openGraph: {
    title: "EventPilot AI",
    description: "Plan a complete event from one sentence with eight coordinated AI agents.",
    type: "website",
    images: ["/og.svg"],
  },
  twitter: { card: "summary_large_image", title: "EventPilot AI", description: "Plan a complete event from one sentence." },
};

export const viewport: Viewport = { themeColor: "#2a1638", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={manrope.variable}>
      <body className="min-h-dvh font-sans">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-marigold-500 focus:px-3 focus:py-2 focus:text-plum-950 button-sm">
          Skip to content
        </a>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
