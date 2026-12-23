import {
  Award,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  CircuitBoard,
  ClipboardCheck,
  Code2,
  Cpu,
  Crown,
  Database,
  FileCheck,
  Flame,
  Footprints,
  Globe,
  GraduationCap,
  Infinity as InfinityIcon,
  Layers,
  ListChecks,
  Medal,
  MessageCircle,
  Network,
  Rocket,
  Sigma,
  Star,
  Sunrise,
  Target,
  Terminal,
  Trophy,
  Zap,
  type LucideIcon,
} from "lucide-react";

const courseIcons: Record<string, LucideIcon> = {
  code: Code2,
  database: Database,
  cpu: Cpu,
  network: Network,
  sigma: Sigma,
  terminal: Terminal,
  circuit: CircuitBoard,
  "circuit-board": CircuitBoard,
  globe: Globe,
  layers: Layers,
  book: BookOpen,
};

export const courseIconKeys = Object.keys(courseIcons);

export function CourseIcon({ icon, className }: { icon: string | null | undefined; className?: string }) {
  const Icon = courseIcons[icon ?? "book"] ?? BookOpen;
  return <Icon className={className} strokeWidth={1.9} />;
}

const achievementIcons: Record<string, LucideIcon> = {
  flame: Flame,
  sunrise: Sunrise,
  "clipboard-check": ClipboardCheck,
  "calendar-check": CalendarCheck,
  footprints: Footprints,
  zap: Zap,
  "book-open": BookOpen,
  "graduation-cap": GraduationCap,
  trophy: Trophy,
  crown: Crown,
  target: Target,
  rocket: Rocket,
  star: Star,
  medal: Medal,
  award: Award,
  infinity: InfinityIcon,
  "calendar-days": CalendarDays,
  "list-checks": ListChecks,
  "message-circle": MessageCircle,
  "file-check": FileCheck,
};

export const achievementIconKeys = Object.keys(achievementIcons);

export function AchievementIcon({ icon, className }: { icon: string | null | undefined; className?: string }) {
  const Icon = achievementIcons[icon ?? "award"] ?? Award;
  return <Icon className={className} strokeWidth={2} />;
}
