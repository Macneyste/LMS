import { Router } from "express";
import { authRouter } from "../controllers/auth.controller";
import { studentsRouter, teachersRouter, usersRouter } from "../controllers/people.controller";

/** Mounts every resource router under /api/v1. */
export const apiRouter = Router();

apiRouter.use("/auth", authRouter);
apiRouter.use("/users", usersRouter);
apiRouter.use("/students", studentsRouter);
apiRouter.use("/teachers", teachersRouter);
