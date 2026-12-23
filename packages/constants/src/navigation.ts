import type { Role } from "./enums";

/** Sidebar entries per role, in the order shown in the reference. */
export interface NavEntry {
  key: string;
  label: string;
  /** Path below the role prefix, e.g. "dashboard" → /student/dashboard. */
  path: string;
  icon: string;
}

const entry = (key: string, label: string, icon: string, path = key): NavEntry => ({ key, label, path, icon });

export const NAVIGATION: Record<Role, NavEntry[]> = {
  ADMIN: [
    entry("dashboard", "Dashboard", "layout-grid"),
    entry("students", "Students", "users"),
    entry("teachers", "Teachers", "user-check"),
    entry("courses", "Courses", "book-open"),
    entry("enrollments", "Enrollments", "clipboard-list"),
    entry("live-classes", "Live Classes", "video"),
    entry("calendar", "Calendar", "calendar"),
    entry("assignments", "Assignments", "file-text"),
    entry("attendance", "Attendance", "user-check-2"),
    entry("grades", "Grades", "bar-chart-3"),
    entry("resources", "Resources", "folder"),
    entry("reports", "Reports", "pie-chart"),
    entry("messages", "Messages", "message-square"),
    entry("settings", "Settings", "settings"),
  ],
  TEACHER: [
    entry("dashboard", "Dashboard", "layout-grid"),
    entry("courses", "My Courses", "book-open"),
    entry("live-classes", "Live Classes", "video"),
    entry("calendar", "Calendar", "calendar"),
    entry("assignments", "Assignments", "file-text"),
    entry("attendance", "Attendance", "user-check-2"),
    entry("grades", "Grades", "bar-chart-3"),
    entry("students", "Students", "users"),
    entry("resources", "Resources", "folder"),
    entry("messages", "Messages", "message-square"),
    entry("settings", "Settings", "settings"),
  ],
  STUDENT: [
    entry("dashboard", "Dashboard", "layout-grid"),
    entry("courses", "My Courses", "book-open"),
    entry("live-classes", "Live Classes", "video"),
    entry("calendar", "Calendar", "calendar"),
    entry("assignments", "Assignments", "file-text"),
    entry("attendance", "Attendance", "user-check-2"),
    entry("grades", "Grades", "bar-chart-3"),
    entry("planner", "Study Planner", "notebook-pen"),
    entry("resources", "Resources", "folder"),
    entry("messages", "Messages", "message-square"),
    entry("settings", "Settings", "settings"),
  ],
};

/** Mobile bottom tabs per role. */
export const MOBILE_TABS: Record<Role, { key: string; label: string; icon: string }[]> = {
  STUDENT: [
    { key: "home", label: "Home", icon: "home" },
    { key: "classes", label: "Classes", icon: "book-open" },
    { key: "planner", label: "Planner", icon: "calendar" },
    { key: "profile", label: "Profile", icon: "user" },
  ],
  TEACHER: [
    { key: "home", label: "Home", icon: "home" },
    { key: "classes", label: "Classes", icon: "book-open" },
    { key: "assignments", label: "Assignments", icon: "file-text" },
    { key: "profile", label: "Profile", icon: "user" },
  ],
  ADMIN: [
    { key: "home", label: "Home", icon: "home" },
    { key: "users", label: "Users", icon: "users" },
    { key: "courses", label: "Courses", icon: "book-open" },
    { key: "profile", label: "Profile", icon: "user" },
  ],
};
