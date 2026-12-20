import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DemoButtons, LoginForm } from "@/components/auth/AuthForms";
import { getCurrentUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect(user.role === "vendor" ? "/vendor" : "/dashboard");
  return (
    <div className="space-y-8">
      <div>
        <h1 className="heading-4 text-plum-950">Welcome back</h1>
        <p className="body-6 mt-2 text-muted">Sign in to plan, book and track your events.</p>
      </div>
      <div className="rounded-2xl border border-marigold-200 bg-marigold-100 p-4">
        <p className="title-4 text-plum-950">Try the demonstration accounts</p>
        <p className="caption-2 mb-3 mt-1 text-plum-900">Fictional vendors and simulated payments. Organizer: demo@eventpilot.ai / demo1234. Vendor: vendor@eventpilot.ai / vendor1234.</p>
        <DemoButtons />
      </div>
      <LoginForm />
    </div>
  );
}
