"use client";

import { useActionState, useState } from "react";
import { RefreshCw } from "lucide-react";
import { createUser } from "@/lib/actions/users";
import { ButtonLink } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import type { Role } from "@/lib/types";

function generatePassword() {
  const letters = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
  const digits = "23456789";
  const bytes = crypto.getRandomValues(new Uint32Array(12));
  const chars = Array.from(bytes, (b, i) => (i % 4 === 3 ? digits[b % digits.length] : letters[b % letters.length]));
  return chars.join("") + "@" + digits[bytes[0] % digits.length];
}

export function UserForm({ role, courses, cancelHref }: { role: Role; courses: { id: string; title: string; code: string }[]; cancelHref: string }) {
  const [state, action] = useActionState(createUser, null);
  const [password, setPassword] = useState("");
  const errors = state?.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="role" value={role} />
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" htmlFor="fullName" errors={errors.fullName}>
          <Input id="fullName" name="fullName" required minLength={2} maxLength={120} autoComplete="off" />
        </Field>
        <Field label="Email" htmlFor="email" errors={errors.email}>
          <Input id="email" name="email" type="email" required autoComplete="off" />
        </Field>
      </div>
      <Field label="Temporary password" htmlFor="password" hint="At least 8 characters with a letter and a number. The user can change it after signing in." errors={errors.password}>
        <div className="flex gap-2">
          <Input id="password" name="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
          <button
            type="button"
            onClick={() => setPassword(generatePassword())}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-line px-3 text-[13px] font-semibold text-primary hover:bg-primary-50"
          >
            <RefreshCw className="h-4 w-4" /> Generate
          </button>
        </div>
      </Field>
      {role !== "admin" && courses.length ? (
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink">{role === "student" ? "Enroll in courses" : "Assign to courses"}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {courses.map((c) => (
              <label key={c.id} className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-line px-3 py-2.5 text-sm hover:bg-primary-50/60 has-[:checked]:border-primary has-[:checked]:bg-primary-50">
                <input type="checkbox" name="courseIds" value={c.id} className="h-4 w-4 accent-[#6C5CE7]" />
                <span className="min-w-0 truncate text-ink">{c.title}</span>
                <span className="ml-auto text-xs text-muted">{c.code}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <SubmitButton pendingLabel="Creating…">Create {role}</SubmitButton>
        <ButtonLink href={cancelHref} variant="outline">
          Cancel
        </ButtonLink>
      </div>
    </form>
  );
}
