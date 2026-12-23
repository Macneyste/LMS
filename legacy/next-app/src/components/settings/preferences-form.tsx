"use client";

import { useActionState } from "react";
import { updateNotificationPreferences, updatePrivacyPreferences } from "@/lib/actions/settings";
import { Toggle } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";

const actions = { notifications: updateNotificationPreferences, privacy: updatePrivacyPreferences };

export function PreferencesForm({
  kind,
  items,
}: {
  kind: keyof typeof actions;
  items: { name: string; label: string; description?: string; checked: boolean }[];
}) {
  const [state, action] = useActionState(actions[kind], null);
  return (
    <form action={action}>
      <FormMessage state={state} className="mb-2" />
      <div className="divide-y divide-line/70">
        {items.map((item) => (
          <Toggle key={item.name} name={item.name} label={item.label} description={item.description} defaultChecked={item.checked} />
        ))}
      </div>
      <div className="mt-4">
        <SubmitButton pendingLabel="Saving…">Save preferences</SubmitButton>
      </div>
    </form>
  );
}
