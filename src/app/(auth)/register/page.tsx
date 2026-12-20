import type { Metadata } from "next";
import { RegisterForm } from "@/components/auth/AuthForms";

export const metadata: Metadata = { title: "Create an account" };

export default function RegisterPage() {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="heading-4 text-plum-950">Create your account</h1>
        <p className="body-6 mt-2 text-muted">Free to plan. You only pay vendors when you book.</p>
      </div>
      <RegisterForm />
    </div>
  );
}
