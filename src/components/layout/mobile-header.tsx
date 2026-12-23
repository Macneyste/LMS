"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";

/** Phone header: back arrow + screen title (+ optional action on the right). */
export function MobileHeader({
  title,
  backHref,
  action,
}: {
  title: ReactNode;
  backHref?: string;
  action?: ReactNode;
}) {
  const router = useRouter();
  const buttonClass =
    "flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-card text-ink shadow-card";
  return (
    <header className="mb-5 flex items-center gap-3 md:hidden">
      {backHref ? (
        <Link href={backHref} aria-label="Back" className={buttonClass}>
          <ArrowLeft className="h-5 w-5" />
        </Link>
      ) : (
        <button type="button" aria-label="Back" onClick={() => router.back()} className={buttonClass}>
          <ArrowLeft className="h-5 w-5" />
        </button>
      )}
      <h1 className="min-w-0 flex-1 truncate text-lg font-semibold text-ink">{title}</h1>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
}
