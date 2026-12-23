import type { RouteObject } from "react-router";
import { Navigate } from "react-router";
import { page } from "@/lib/lazy";

export const routes: RouteObject[] = [
  { index: true, element: <Navigate to="dashboard" replace /> },
  { path: "dashboard", ...page(() => import("./dashboard"), "StudentDashboardPage") },
];
