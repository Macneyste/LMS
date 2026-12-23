import type { RouteObject } from "react-router";
import { Navigate } from "react-router";
import { page } from "@/lib/lazy";
import { sharedRoutes } from "../shared/routes";

export const routes: RouteObject[] = [
  { index: true, element: <Navigate to="dashboard" replace /> },
  ...sharedRoutes("TEACHER"),
];
