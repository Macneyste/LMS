import type { Role } from "@learnova/constants";

export interface AuthUser {
  id: string;
  sessionId: string;
  role: Role;
  email: string;
  firstName: string;
  lastName: string;
  timezone: string;
  /** How the request authenticated: cookie (web) or bearer (mobile/API). */
  via: "cookie" | "bearer";
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      requestId?: string;
    }
  }
}

export {};
