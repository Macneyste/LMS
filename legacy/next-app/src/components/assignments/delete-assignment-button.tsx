"use client";

import { useTransition } from "react";
import { Trash2 } from "lucide-react";
import { deleteAssignment } from "@/lib/actions/assignments";
import { Button } from "@/components/ui/button";

export function DeleteAssignmentButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={pending}
      className="text-danger hover:bg-danger-light hover:text-danger"
      onClick={() => {
        if (!confirm("Delete this assignment and all submissions and grades?")) return;
        start(async () => {
          const result = await deleteAssignment(id);
          if (result && !result.ok) alert(result.message);
        });
      }}
    >
      <Trash2 className="h-4 w-4" /> Delete
    </Button>
  );
}
