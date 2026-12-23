import type { RouteObject } from "react-router";
import { Navigate } from "react-router";
import { page } from "@/lib/lazy";
import { sharedRoutes } from "../shared/routes";

const courses = () => import("../staff/courses");

export const routes: RouteObject[] = [
  { index: true, element: <Navigate to="dashboard" replace /> },
  { path: "dashboard", ...page(() => import("./dashboard"), "TeacherDashboardPage") },
  { path: "courses", ...page(courses, "StaffCoursesPage") },
  { path: "courses/:courseId", ...page(courses, "CourseManagePage") },
  { path: "courses/:courseId/lessons/new", ...page(courses, "LessonEditorPage") },
  { path: "courses/:courseId/lessons/:lessonId/edit", ...page(courses, "LessonEditorPage") },
  ...sharedRoutes("TEACHER"),
];
