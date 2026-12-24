import type { RouteObject } from "react-router";
import { Navigate } from "react-router";
import { page } from "@/lib/lazy";
import { sharedRoutes } from "../shared/routes";

const people = () => import("./people");
const courses = () => import("./courses");
const staffCourses = () => import("../staff/courses");
const assignments = () => import("../staff/assignments");
const attendance = () => import("../staff/attendance");

export const routes: RouteObject[] = [
  { index: true, element: <Navigate to="dashboard" replace /> },
  { path: "dashboard", ...page(() => import("./dashboard"), "AdminDashboardPage") },
  { path: "students", ...page(people, "AdminStudentsPage") },
  { path: "students/new", ...page(people, "AdminStudentNewPage") },
  { path: "students/:studentId", ...page(people, "AdminStudentDetailPage") },
  { path: "teachers", ...page(people, "AdminTeachersPage") },
  { path: "teachers/new", ...page(people, "AdminTeacherNewPage") },
  { path: "teachers/:teacherId", ...page(people, "AdminTeacherDetailPage") },
  { path: "courses", ...page(staffCourses, "StaffCoursesPage") },
  { path: "courses/new", ...page(courses, "AdminCourseNewPage") },
  { path: "courses/categories", ...page(() => import("./categories"), "CourseCategoriesPage") },
  { path: "courses/:courseId", ...page(courses, "AdminCourseDetailPage") },
  { path: "courses/:courseId/edit", ...page(courses, "AdminCourseEditPage") },
  { path: "courses/:courseId/lessons/new", ...page(staffCourses, "LessonEditorPage") },
  { path: "courses/:courseId/lessons/:lessonId/edit", ...page(staffCourses, "LessonEditorPage") },
  { path: "enrollments", ...page(() => import("./enrollments"), "AdminEnrollmentsPage") },
  { path: "assignments", ...page(assignments, "StaffAssignmentsPage") },
  { path: "assignments/new", ...page(assignments, "AssignmentEditorPage") },
  { path: "assignments/:assignmentId", ...page(assignments, "StaffAssignmentDetailPage") },
  { path: "assignments/:assignmentId/edit", ...page(assignments, "AssignmentEditorPage") },
  { path: "attendance", ...page(attendance, "StaffAttendancePage") },
  { path: "attendance/:classId", ...page(attendance, "TakeAttendancePage") },
  { path: "grades", ...page(() => import("../staff/grades"), "StaffGradesPage") },
  { path: "reports", ...page(() => import("./reports"), "AdminReportsPage") },
  { path: "settings/audit-log", ...page(() => import("./audit-log"), "AuditLogPage") },
  ...sharedRoutes("ADMIN"),
];
