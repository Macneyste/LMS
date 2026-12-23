import type { RouteObject } from "react-router";
import { Navigate } from "react-router";
import { page } from "@/lib/lazy";
import { sharedRoutes } from "../shared/routes";

const courses = () => import("./courses");
const assignments = () => import("./assignments");
const progress = () => import("./progress");
const planner = () => import("./planner");

export const routes: RouteObject[] = [
  { index: true, element: <Navigate to="dashboard" replace /> },
  { path: "dashboard", ...page(() => import("./dashboard"), "StudentDashboardPage") },
  { path: "courses", ...page(courses, "StudentCoursesPage") },
  { path: "courses/:courseId", ...page(courses, "StudentCourseDetailPage") },
  { path: "lessons/:lessonId", ...page(courses, "StudentLessonPage") },
  { path: "assignments", ...page(assignments, "StudentAssignmentsPage") },
  { path: "assignments/:assignmentId", ...page(assignments, "StudentAssignmentDetailPage") },
  { path: "attendance", ...page(progress, "StudentAttendancePage") },
  { path: "grades", ...page(progress, "StudentGradesPage") },
  { path: "progress", ...page(progress, "StudentProgressPage") },
  { path: "achievements", ...page(progress, "StudentAchievementsPage") },
  { path: "achievements/celebrate", ...page(progress, "StudentCelebratePage") },
  { path: "planner", ...page(planner, "StudentPlannerPage") },
  { path: "planner/new", ...page(planner, "StudentPlanNewPage") },
  { path: "planner/:planId/edit", ...page(planner, "StudentPlanEditPage") },
  { path: "planner/goals", ...page(planner, "StudentGoalsPage") },
  { path: "planner/goals/new", ...page(planner, "StudentGoalNewPage") },
  { path: "planner/goals/:goalId", ...page(planner, "StudentGoalDetailPage") },
  { path: "planner/goals/:goalId/edit", ...page(planner, "StudentGoalEditPage") },
  ...sharedRoutes("STUDENT"),
];
