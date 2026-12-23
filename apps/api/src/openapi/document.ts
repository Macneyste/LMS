import { z } from "zod";
import { env } from "../config/env";
import { routeRegistry } from "./registry";

function jsonSchema(schema: z.ZodType, io: "input" | "output" = "input") {
  try {
    return z.toJSONSchema(schema, { io, unrepresentable: "any" }) as Record<string, unknown>;
  } catch {
    return { type: "object" };
  }
}

function queryParameters(schema: z.ZodType) {
  const s = jsonSchema(schema) as { properties?: Record<string, Record<string, unknown>>; required?: string[] };
  return Object.entries(s.properties ?? {}).map(([name, prop]) => ({
    name,
    in: "query",
    required: s.required?.includes(name) ?? false,
    schema: prop,
  }));
}

const errorSchema = {
  type: "object",
  properties: {
    error: {
      type: "object",
      properties: {
        code: { type: "string" },
        message: { type: "string" },
        details: {},
        requestId: { type: "string" },
      },
      required: ["code", "message"],
    },
  },
};

/** OpenAPI 3.1 document generated from the registered routes and their Zod schemas. */
export function buildOpenApiDocument() {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const r of routeRegistry) {
    const fullPath = `/api/v1${r.path}`;
    const parameters: unknown[] = [];
    for (const m of fullPath.matchAll(/\{(\w+)\}/g)) {
      parameters.push({ name: m[1], in: "path", required: true, schema: { type: "string", format: "uuid" } });
    }
    if (r.query) parameters.push(...queryParameters(r.query));

    const responses: Record<string, unknown> = {
      [String(r.status)]: r.binary
        ? { description: "File download", content: { "application/octet-stream": { schema: { type: "string", format: "binary" } } } }
        : { description: "Success", content: { "application/json": { schema: { type: "object", properties: { data: {}, meta: {} } } } } },
      "4XX": { description: "Client error", content: { "application/json": { schema: errorSchema } } },
    };
    if (!r.isPublic) {
      responses["401"] = { description: "Not signed in or session expired", content: { "application/json": { schema: errorSchema } } };
      responses["403"] = { description: "Not allowed", content: { "application/json": { schema: errorSchema } } };
    }

    paths[fullPath] ??= {};
    paths[fullPath][r.method] = {
      tags: [r.tag],
      summary: r.summary,
      description: [r.description, r.roles?.length ? `Roles: ${r.roles.join(", ")}` : r.isPublic ? "Public" : "Any signed-in user"]
        .filter(Boolean)
        .join("\n\n"),
      security: r.isPublic ? [] : [{ bearerAuth: [] }, { cookieAuth: [] }],
      parameters,
      ...(r.body
        ? { requestBody: { required: true, content: { "application/json": { schema: jsonSchema(r.body) } } } }
        : r.multipart
          ? {
              requestBody: {
                required: true,
                content: { "multipart/form-data": { schema: { type: "object", properties: { file: { type: "string", format: "binary" }, purpose: { type: "string" } } } } },
              },
            }
          : {}),
      responses,
    };
  }

  return {
    openapi: "3.1.0",
    info: {
      title: "Learnova LMS API",
      version: "1.0.0",
      description:
        "REST API shared by the Learnova web and mobile apps. Successful responses are wrapped in `{ data }` (lists add `meta` with pagination); errors use `{ error: { code, message, details } }`. Web clients authenticate with HttpOnly cookies and must echo the `lv_csrf` cookie in an `X-CSRF-Token` header on state-changing requests; mobile clients send `Authorization: Bearer <accessToken>`.",
    },
    servers: [{ url: env.API_URL }],
    components: {
      securitySchemes: {
        bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
        cookieAuth: { type: "apiKey", in: "cookie", name: "lv_access" },
      },
    },
    tags: [...new Set(routeRegistry.map((r) => r.tag))].map((name) => ({ name })),
    paths,
  };
}
