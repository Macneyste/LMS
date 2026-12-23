import type { z } from "zod";

export interface RegisteredRoute {
  method: "get" | "post" | "patch" | "put" | "delete";
  path: string;
  tag: string;
  summary: string;
  description?: string;
  roles?: string[];
  isPublic?: boolean;
  body?: z.ZodType;
  query?: z.ZodType;
  status: number;
  multipart?: boolean;
  binary?: boolean;
}

/** Every route registers itself here; the OpenAPI document is built from it. */
export const routeRegistry: RegisteredRoute[] = [];
