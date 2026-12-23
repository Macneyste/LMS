import type { ComponentType } from "react";
import type { RouteObject } from "react-router";

/** Lazy route helper: `{ path: "x", ...page(() => import("./x"), "XPage") }`. */
export function page<M extends Record<string, unknown>>(load: () => Promise<M>, name: keyof M & string): Pick<RouteObject, "lazy"> {
  return { lazy: async () => ({ Component: (await load())[name] as ComponentType }) };
}
