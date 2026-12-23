"use client";

import { useState, useTransition } from "react";
import { Archive, ArchiveRestore, Trash2 } from "lucide-react";
import { deleteGoal, setGoalArchived } from "@/lib/actions/planner";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import type { ActionState, GoalStatus } from "@/lib/types";

export function GoalManageButtons({ id, status }: { id: string; status: GoalStatus }) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<ActionState | null>(null);
  return (
    <div className="space-y-3">
      <FormMessage state={state} />
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={pending}
          onClick={() => start(async () => setState(await setGoalArchived(id, status !== "archived")))}
        >
          {status === "archived" ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
          {status === "archived" ? "Restore" : "Archive"}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          disabled={pending}
          className="text-danger hover:bg-danger-light hover:text-danger"
          onClick={() => {
            if (confirm("Delete this goal permanently?")) start(async () => setState(await deleteGoal(id)));
          }}
        >
          <Trash2 className="h-4 w-4" /> Delete
        </Button>
      </div>
    </div>
  );
}
