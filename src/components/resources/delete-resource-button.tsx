"use client";

import { useTransition } from "react";
import { Trash2 } from "lucide-react";
import { deleteResource } from "@/lib/actions/resources";

export function DeleteResourceButton({ id, title }: { id: string; title: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      aria-label={`Delete ${title}`}
      title="Delete"
      onClick={() => {
        if (!confirm(`Delete "${title}"?`)) return;
        start(async () => {
          const result = await deleteResource(id);
          if (!result.ok) alert(result.message);
        });
      }}
      className="flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-danger-light hover:text-danger disabled:opacity-50"
    >
      <Trash2 className="h-4 w-4" />
    </button>
  );
}
