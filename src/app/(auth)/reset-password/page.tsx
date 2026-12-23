"use client";

import { useActionState } from "react";
import { resetPassword } from "@/lib/actions/auth";
import { Field, Input } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";

export default function ResetPasswordPage() {
  const [state, action] = useActionState(resetPassword, null);
  return (
    <>
      <h1 className="text-xl font-bold text-ink">Set a new password</h1>
      <p className="mb-6 mt-1 text-sm text-muted">Use at least 8 characters with letters and numbers.</p>
      <form action={action} className="space-y-4" noValidate>
        <FormMessage state={state} />
        <Field label="New password" htmlFor="password" errors={state?.fieldErrors?.password}>
          <Input id="password" name="password" type="password" autoComplete="new-password" required />
        </Field>
        <Field label="Confirm password" htmlFor="confirm" errors={state?.fieldErrors?.confirm}>
          <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
        </Field>
        <SubmitButton className="w-full" size="lg" pendingLabel="Saving…">
          Update password
        </SubmitButton>
      </form>
    </>
  );
}
