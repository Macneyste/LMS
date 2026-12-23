import { Router, type NextFunction, type Request, type RequestHandler, type Response } from "express";
import { z } from "zod";
import type { Role } from "@learnova/constants";
import { requireAuth, requireRole } from "../middleware/auth";
import { routeRegistry, type RegisteredRoute } from "../openapi/registry";
import type { AuthUser } from "../types/express";
import { ApiError } from "./http";

type Method = RegisteredRoute["method"];
type Schema = z.ZodType | undefined;
type Out<S extends Schema> = S extends z.ZodType ? z.output<S> : Record<string, never>;
type ParamsOf<Path extends string> = Path extends `${string}:id${string}` ? { id: string } : Record<string, string>;

export interface RouteContext<B extends Schema, Q extends Schema, Path extends string> {
  body: Out<B>;
  query: Out<Q>;
  params: ParamsOf<Path>;
  /** The signed-in user (undefined only on public routes). */
  user: AuthUser;
  req: Request;
  res: Response;
}

export interface RouteDefinition<B extends Schema, Q extends Schema> {
  summary: string;
  description?: string;
  /** Roles allowed; omit for any signed-in user. */
  roles?: Role[];
  /** No authentication required. */
  isPublic?: boolean;
  body?: B;
  query?: Q;
  status?: number;
  /** Extra middleware run after authentication (uploads, rate limits…). */
  use?: RequestHandler[];
  multipart?: boolean;
  binary?: boolean;
}

/** Marker for paginated responses. */
export interface Paginated<T> {
  __paginated: true;
  data: T[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

export function page<T>(data: T[], total: number, q: { page: number; pageSize: number }): Paginated<T> {
  return {
    __paginated: true,
    data,
    meta: { page: q.page, pageSize: q.pageSize, total, totalPages: Math.max(1, Math.ceil(total / q.pageSize)) },
  };
}

const idParams = z.object({ id: z.uuid({ message: "Invalid id" }) });

export function formatZodError(error: z.ZodError) {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    fields[key] ??= issue.message;
  }
  return { fields };
}

export function parseOrThrow<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const r = schema.safeParse(value);
  if (!r.success) throw ApiError.validation(formatZodError(r.error));
  return r.data;
}

type Handler<B extends Schema, Q extends Schema, Path extends string> = (ctx: RouteContext<B, Q, Path>) => unknown;

/**
 * Typed router: validates params/query/body with Zod, enforces authentication
 * and roles, wraps results in `{ data }` (or `{ data, meta }` for pages) and
 * registers each endpoint for the OpenAPI document.
 */
export function createRoutes(mount: string, tag: string) {
  const router = Router();

  function add(method: Method, path: string, def: RouteDefinition<Schema, Schema>, handler: Handler<Schema, Schema, string>) {
    const hasId = path.includes(":id");
    const status = def.status ?? (method === "post" ? 201 : 200);
    routeRegistry.push({
      method,
      path: `${mount}${path === "/" ? "" : path}`.replace(/:(\w+)/g, "{$1}") || "/",
      tag,
      summary: def.summary,
      description: def.description,
      roles: def.roles,
      isPublic: def.isPublic,
      body: def.body,
      query: def.query,
      status,
      multipart: def.multipart,
      binary: def.binary,
    });

    const chain: RequestHandler[] = [];
    if (!def.isPublic) chain.push(requireAuth as RequestHandler);
    if (def.roles?.length) chain.push(requireRole(...def.roles));
    if (def.use) chain.push(...def.use);

    chain.push(async (req: Request, res: Response, next: NextFunction) => {
      try {
        const params = hasId ? parseOrThrow(idParams, req.params) : req.params;
        const query = def.query ? parseOrThrow(def.query, req.query) : {};
        const body = def.body ? parseOrThrow(def.body, req.body ?? {}) : {};
        const result = await handler({
          body: body as never,
          query: query as never,
          params: params as never,
          user: req.user as AuthUser,
          req,
          res,
        });
        if (res.headersSent) return;
        if (result === undefined) {
          res.status(204).end();
          return;
        }
        if (result && typeof result === "object" && (result as Paginated<unknown>).__paginated) {
          const { data, meta } = result as Paginated<unknown>;
          res.status(200).json({ data, meta });
          return;
        }
        res.status(status).json({ data: result });
      } catch (err) {
        next(err);
      }
    });

    router[method](path, ...chain);
  }

  return {
    router,
    get<Path extends string, Q extends Schema = undefined>(path: Path, def: RouteDefinition<undefined, Q>, handler: Handler<undefined, Q, Path>) {
      add("get", path, def as RouteDefinition<Schema, Schema>, handler as Handler<Schema, Schema, string>);
    },
    post<Path extends string, B extends Schema = undefined, Q extends Schema = undefined>(path: Path, def: RouteDefinition<B, Q>, handler: Handler<B, Q, Path>) {
      add("post", path, def as RouteDefinition<Schema, Schema>, handler as Handler<Schema, Schema, string>);
    },
    patch<Path extends string, B extends Schema = undefined, Q extends Schema = undefined>(path: Path, def: RouteDefinition<B, Q>, handler: Handler<B, Q, Path>) {
      add("patch", path, def as RouteDefinition<Schema, Schema>, handler as Handler<Schema, Schema, string>);
    },
    put<Path extends string, B extends Schema = undefined, Q extends Schema = undefined>(path: Path, def: RouteDefinition<B, Q>, handler: Handler<B, Q, Path>) {
      add("put", path, def as RouteDefinition<Schema, Schema>, handler as Handler<Schema, Schema, string>);
    },
    delete<Path extends string, Q extends Schema = undefined>(path: Path, def: RouteDefinition<undefined, Q>, handler: Handler<undefined, Q, Path>) {
      add("delete", path, def as RouteDefinition<Schema, Schema>, handler as Handler<Schema, Schema, string>);
    },
  };
}
