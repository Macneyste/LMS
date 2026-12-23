"use client";

import { useTransition } from "react";
import { Trash2 } from "lucide-react";
import { deleteAnnouncement } from "@/lib/actions/announcements";

export function DeleteAnnouncementButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      aria-label="Delete announcement"
      onClick={() => {
        if (!confirm("Delete this announcement?")) return;
        start(async () => {
          const result = await deleteAnnouncement(id);
          if (!result.ok) alert(result.message);
        });
      }}
      className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-danger-light hover:text-danger disabled:opacity-50"
    >
      <Trash2 className="h-4 w-4" />
    </button>
  );
}
