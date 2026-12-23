"use client";

import { useActionState, useMemo } from "react";
import { updateTimezone } from "@/lib/actions/settings";
import { Field, Select } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";

export function TimezoneForm({ current }: { current: string }) {
  const [state, action] = useActionState(updateTimezone, null);
  const zones = useMemo(() => {
    const supported = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];
    return Array.from(new Set(["UTC", current, ...supported]));
  }, [current]);
  const detected = typeof window !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : null;
  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      <Field
        label="Timezone"
        htmlFor="timezone"
        hint={detected && detected !== current ? `Your device is set to ${detected.replace(/_/g, " ")}.` : "Class times and deadlines are shown in this timezone."}
        errors={state?.fieldErrors?.timezone}
      >
        <Select id="timezone" name="timezone" defaultValue={current} className="sm:max-w-sm">
          {zones.map((z) => (
            <option key={z} value={z}>
              {z.replace(/_/g, " ")}
            </option>
          ))}
        </Select>
      </Field>
      <SubmitButton pendingLabel="Saving…">Save timezone</SubmitButton>
    </form>
  );
}
