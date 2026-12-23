import { Router } from "express";
import { assignmentsRouter, gradesRouter, submissionsRouter } from "../controllers/assignments.controller";
import { authRouter } from "../controllers/auth.controller";
import { modulesRouter, lessonsRouter } from "../controllers/content.controller";
import { categoriesRouter, coursesRouter } from "../controllers/courses.controller";
import { enrollmentsRouter } from "../controllers/enrollments.controller";
import { integrationsRouter, liveClassesRouter, recordingsRouter } from "../controllers/live-classes.controller";
import { studentsRouter, teachersRouter, usersRouter } from "../controllers/people.controller";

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
