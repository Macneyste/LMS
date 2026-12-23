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
} from "lucide-react-native";

/** Same icon keys as the web app, so a course or badge looks the same everywhere. */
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

export function CourseIcon({ icon, color, size = 20 }: { icon: string | null | undefined; color: string; size?: number }) {
  const Icon = courseIcons[icon ?? "book"] ?? BookOpen;
  return <Icon color={color} size={size} strokeWidth={1.9} />;
}

export function AchievementIcon({ icon, color, size = 24 }: { icon: string | null | undefined; color: string; size?: number }) {
  const Icon = achievementIcons[icon ?? "award"] ?? Award;
  return <Icon color={color} size={size} strokeWidth={2} />;
}
