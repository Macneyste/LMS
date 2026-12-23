"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { changePassword, sendPasswordResetEmail } from "@/lib/actions/settings";
import { Field, Input } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionState } from "@/lib/types";

export function PasswordForm() {
  const [state, action] = useActionState(changePassword, null);
  const [resetState, setResetState] = useState<ActionState | null>(null);
  const [pending, start] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) form.current?.reset();
  }, [state]);
  const errors = state?.fieldErrors ?? {};
  return (
    <form ref={form} action={action} className="space-y-4">
      <FormMessage state={state ?? resetState} />
      <Field label="Current password" htmlFor="currentPassword" errors={errors.currentPassword}>
        <Input id="currentPassword" name="currentPassword" type="password" autoComplete="current-password" required />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="New password" htmlFor="password" hint="At least 8 characters with a letter and a number." errors={errors.password}>
          <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} />
        </Field>
        <Field label="Confirm new password" htmlFor="confirmPassword" errors={errors.confirmPassword}>
          <Input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" required />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <SubmitButton pendingLabel="Updating…">Change password</SubmitButton>
        <button
          type="button"
          disabled={pending}
          onClick={() => start(async () => setResetState(await sendPasswordResetEmail()))}
          className="text-[13px] font-semibold text-primary hover:underline disabled:opacity-60"
        >
          Forgot it? Email me a reset link
        </button>
      </div>
    </form>
  );
}
