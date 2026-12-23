import { createBrowserRouter } from "react-router";
import { HomeRedirect, RoleShell } from "./components/layout/app-shell";
import { page } from "./lib/lazy";
import { NotFoundPage, RouteError } from "./pages/errors";
import { routes as adminRoutes } from "./pages/admin/routes";
import { routes as studentRoutes } from "./pages/student/routes";
import { routes as teacherRoutes } from "./pages/teacher/routes";

const auth = () => import("./pages/auth/auth-pages");

export const router = createBrowserRouter([
  {
    errorElement: <RouteError />,
    children: [
      { index: true, element: <HomeRedirect /> },
      {
        ...page(auth, "AuthLayout"),
        children: [
          { path: "login", ...page(auth, "LoginPage") },
          { path: "forgot-password", ...page(auth, "ForgotPasswordPage") },
          { path: "verify-code", ...page(auth, "VerifyCodePage") },
          { path: "reset-password", ...page(auth, "ResetPasswordPage") },
          { path: "change-password", ...page(auth, "ChangePasswordPage") },
          { path: "verify-email", ...page(auth, "VerifyEmailPage") },
          { path: "session-expired", ...page(auth, "SessionExpiredPage") },
          { path: "activate", ...page(auth, "ActivatePage") },
        ],
      },
      { path: "student", element: <RoleShell role="STUDENT" />, children: studentRoutes },
      { path: "teacher", element: <RoleShell role="TEACHER" />, children: teacherRoutes },
      { path: "admin", element: <RoleShell role="ADMIN" />, children: adminRoutes },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
]);
