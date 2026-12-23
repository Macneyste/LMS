import { Router } from "express";
import { assignmentsRouter, gradesRouter, submissionsRouter } from "../controllers/assignments.controller";
import { attendanceRouter } from "../controllers/attendance.controller";
import { authRouter } from "../controllers/auth.controller";
import { calendarRouter, resourcesRouter } from "../controllers/calendar.controller";
import { lessonsRouter, modulesRouter } from "../controllers/content.controller";
import { categoriesRouter, coursesRouter } from "../controllers/courses.controller";
import { enrollmentsRouter } from "../controllers/enrollments.controller";
import { integrationsRouter, liveClassesRouter, recordingsRouter } from "../controllers/live-classes.controller";
import { studentsRouter, teachersRouter, usersRouter } from "../controllers/people.controller";
import { studyGoalsRouter, studyPlansRouter } from "../controllers/planner.controller";
import { achievementsRouter, progressRouter } from "../controllers/progress.controller";

/** Mounts every resource router under /api/v1. */
export const apiRouter = Router();

apiRouter.use("/auth", authRouter);
apiRouter.use("/users", usersRouter);
apiRouter.use("/students", studentsRouter);
apiRouter.use("/teachers", teachersRouter);
apiRouter.use("/courses", coursesRouter);
apiRouter.use("/course-categories", categoriesRouter);
apiRouter.use("/modules", modulesRouter);
apiRouter.use("/lessons", lessonsRouter);
apiRouter.use("/enrollments", enrollmentsRouter);
apiRouter.use("/live-classes", liveClassesRouter);
apiRouter.use("/recordings", recordingsRouter);
apiRouter.use("/integrations", integrationsRouter);
apiRouter.use("/assignments", assignmentsRouter);
apiRouter.use("/submissions", submissionsRouter);
apiRouter.use("/grades", gradesRouter);
apiRouter.use("/attendance", attendanceRouter);
apiRouter.use("/study-plans", studyPlansRouter);
apiRouter.use("/study-goals", studyGoalsRouter);
apiRouter.use("/progress", progressRouter);
apiRouter.use("/achievements", achievementsRouter);
apiRouter.use("/calendar", calendarRouter);
apiRouter.use("/resources", resourcesRouter);
