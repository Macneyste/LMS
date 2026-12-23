import {
  Award,
  BarChart3,
  BookOpen,
  CalendarCheck2,
  CalendarDays,
  ClipboardList,
  FolderOpen,
  GraduationCap,
  Home,
  LayoutGrid,
  MessageSquareText,
  NotebookPen,
  Settings,
  User,
  UserPlus,
  Users,
  Video,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "@/lib/types";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
}

export const sidebarNav: Record<Role, NavItem[]> = {
  student: [
    { label: "Dashboard", href: "/student/dashboard", icon: LayoutGrid },
    { label: "My Courses", href: "/student/courses", icon: BookOpen },
    { label: "Live Classes", href: "/student/live-classes", icon: Video },
    { label: "Calendar", href: "/student/calendar", icon: CalendarDays },
    { label: "Assignments", href: "/student/assignments", icon: ClipboardList },
    { label: "Attendance", href: "/student/attendance", icon: CalendarCheck2 },
    { label: "Grades", href: "/student/grades", icon: Award },
    { label: "Study Planner", href: "/student/planner", icon: NotebookPen },
    { label: "Resources", href: "/student/resources", icon: FolderOpen },
    { label: "Messages", href: "/student/messages", icon: MessageSquareText },
    { label: "Settings", href: "/student/settings", icon: Settings },
  ],
  teacher: [
    { label: "Dashboard", href: "/teacher/dashboard", icon: LayoutGrid },
    { label: "My Courses", href: "/teacher/courses", icon: BookOpen },
    { label: "Live Classes", href: "/teacher/live-classes", icon: Video },
    { label: "Calendar", href: "/teacher/calendar", icon: CalendarDays },
    { label: "Assignments", href: "/teacher/assignments", icon: ClipboardList },
    { label: "Attendance", href: "/teacher/attendance", icon: CalendarCheck2 },
    { label: "Grades", href: "/teacher/grades", icon: Award },
    { label: "Students", href: "/teacher/students", icon: Users },
    { label: "Resources", href: "/teacher/resources", icon: FolderOpen },
    { label: "Messages", href: "/teacher/messages", icon: MessageSquareText },
    { label: "Settings", href: "/teacher/settings", icon: Settings },
  ],
  admin: [
    { label: "Dashboard", href: "/admin/dashboard", icon: LayoutGrid },
    { label: "Students", href: "/admin/students", icon: GraduationCap },
    { label: "Teachers", href: "/admin/teachers", icon: Users },
    { label: "Courses", href: "/admin/courses", icon: BookOpen },
    { label: "Enrollments", href: "/admin/enrollments", icon: UserPlus },
    { label: "Live Classes", href: "/admin/live-classes", icon: Video },
    { label: "Calendar", href: "/admin/calendar", icon: CalendarDays },
    { label: "Assignments", href: "/admin/assignments", icon: ClipboardList },
    { label: "Attendance", href: "/admin/attendance", icon: CalendarCheck2 },
    { label: "Grades", href: "/admin/grades", icon: Award },
    { label: "Resources", href: "/admin/resources", icon: FolderOpen },
    { label: "Reports", href: "/admin/reports", icon: BarChart3 },
    { label: "Messages", href: "/admin/messages", icon: MessageSquareText },
    { label: "Settings", href: "/admin/settings", icon: Settings },
  ],
};

/** Mobile bottom navigation (Home · Classes · Planner · Profile for students). */
export const bottomNav: Record<Role, NavItem[]> = {
  student: [
    { label: "Home", href: "/student/dashboard", icon: Home },
    { label: "Classes", href: "/student/live-classes", icon: Video },
    { label: "Planner", href: "/student/planner", icon: CalendarDays },
    { label: "Profile", href: "/student/settings", icon: User },
  ],
  teacher: [
    { label: "Home", href: "/teacher/dashboard", icon: Home },
    { label: "Classes", href: "/teacher/live-classes", icon: Video },
    { label: "Calendar", href: "/teacher/calendar", icon: CalendarDays },
    { label: "Profile", href: "/teacher/settings", icon: User },
  ],
  admin: [
    { label: "Home", href: "/admin/dashboard", icon: Home },
    { label: "Courses", href: "/admin/courses", icon: BookOpen },
    { label: "Calendar", href: "/admin/calendar", icon: CalendarDays },
    { label: "Profile", href: "/admin/settings", icon: User },
  ],
};

export function isActivePath(pathname: string, href: string) {
  if (href.endsWith("/dashboard")) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}
