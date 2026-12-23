import { CheckCircle2, AlertCircle } from "lucide-react";
import type { ActionState } from "@/lib/types";
import { cn } from "@/lib/utils";

export function FormMessage({ state, className }: { state?: ActionState | null; className?: string }) {
  if (!state?.message) return null;
  const Icon = state.ok ? CheckCircle2 : AlertCircle;
  return (
    <p
      role={state.ok ? "status" : "alert"}
      className={cn(
        "flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-[13px] font-medium",
        state.ok ? "bg-success-light text-success-600" : "bg-danger-light text-danger-600",
        className,
      )}
    >
      <Icon className="mt-px h-4 w-4 shrink-0" />
      {state.message}
    </p>
  );
}
