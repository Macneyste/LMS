import { Link } from "react-router";
import { Plus } from "lucide-react";

/** Purple rounded floating action button (above the bottom navigation on phones). */
export function Fab({ href, label }: { href: string; label: string }) {
  return (
    <Link
      to={href}
      aria-label={label}
      title={label}
      className="bg-brand-gradient fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-5 z-30 flex h-14 w-14 items-center justify-center rounded-2xl text-white shadow-fab transition-transform hover:scale-105 md:bottom-8 md:right-8"
    >
      <Plus className="h-6 w-6" strokeWidth={2.4} />
    </Link>
  );
}
