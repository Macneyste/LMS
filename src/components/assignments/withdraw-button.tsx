"use client";

import { useState, useTransition } from "react";
import { withdrawSubmission } from "@/lib/actions/submissions";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import type { ActionState } from "@/lib/types";

export function WithdrawButton({ assignmentId }: { assignmentId: string }) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<ActionState | null>(null);
  return (
    <div className="space-y-3">
      <FormMessage state={state} />
      <Button
        variant="outline"
        disabled={pending}
        onClick={() => {
          if (!confirm("Withdraw this submission so you can edit it?")) return;
          start(async () => setState(await withdrawSubmission(assignmentId)));
        }}
      >
        Withdraw &amp; edit
      </Button>
    </div>
  );
}
