import { cn, initials } from "@/lib/utils";

const gradients = [
  "from-[#8b7cf6] to-[#5146e5]",
  "from-[#7fa8f8] to-[#5146e5]",
  "from-[#ffc785] to-[#f29b2e]",
  "from-[#86d6b1] to-[#3fae7c]",
  "from-[#f69aa6] to-[#e04b5e]",
];

function pick(seed: string) {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  return gradients[Math.abs(hash) % gradients.length];
}

export function Avatar({
  name,
  src,
  size = 40,
  className,
  ring,
}: {
  name: string;
  src?: string | null;
  size?: number;
  className?: string;
  ring?: boolean;
}) {
  const style = { width: size, height: size };
  const ringClass = ring ? "ring-2 ring-white shadow-card" : "";
  if (src) {
    return (
      <span className={cn("relative inline-block shrink-0 overflow-hidden rounded-full bg-primary-light", ringClass, className)} style={style}>
        <img src={src} alt={name} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
      </span>
    );
  }
  return (
    <span
      aria-label={name}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br font-semibold text-white",
        pick(name || "?"),
        ringClass,
        className,
      )}
      style={{ ...style, fontSize: Math.max(11, Math.round(size * 0.36)) }}
    >
      {initials(name)}
    </span>
  );
}
