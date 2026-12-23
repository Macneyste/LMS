"use client";

import Link from "next/link";
import { useActionState } from "react";
import { ArrowLeft, Mail } from "lucide-react";
import { requestPasswordReset } from "@/lib/actions/auth";
import { Field, Input } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";

export default function ForgotPasswordPage() {
  const [state, action] = useActionState(requestPasswordReset, null);
  return (
    <>
      <h1 className="text-xl font-bold text-ink">Forgot password?</h1>
      <p className="mb-6 mt-1 text-sm text-muted">Enter your email and we will send you a reset link.</p>
      <form action={action} className="space-y-4" noValidate>
        <FormMessage state={state} />
        <Field label="Email" htmlFor="email" errors={state?.fieldErrors?.email}>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted" />
            <Input id="email" name="email" type="email" autoComplete="email" required className="pl-11" placeholder="you@learnova.edu" />
          </div>
        </Field>
        <SubmitButton className="w-full" size="lg" pendingLabel="Sending…">
          Send reset link
        </SubmitButton>
      </form>
      <Link href="/login" className="mt-6 inline-flex items-center gap-1.5 text-[13px] font-medium text-primary hover:underline">
        <ArrowLeft className="h-4 w-4" /> Back to sign in
      </Link>
    </>
  );
}
