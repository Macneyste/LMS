import "server-only";
import { z } from "zod";
import { AuthorizationError } from "@/lib/auth";
import type { ActionState } from "@/lib/types";

export const ok = (message?: string, extra: Partial<ActionState> = {}): ActionState => ({
  ok: true,
  message,
  ...extra,
});

export const fail = (message: string, extra: Partial<ActionState> = {}): ActionState => ({
  ok: false,
  message,
  ...extra,
});

/** Validate FormData (or a plain object) with a Zod schema. */
export function parseForm<T extends z.ZodType>(
  schema: T,
  input: FormData | Record<string, unknown>,
): { data: z.infer<T>; error?: undefined } | { data?: undefined; error: ActionState } {
  const raw = input instanceof FormData ? formDataToObject(input) : input;
  const result = schema.safeParse(raw);
  if (!result.success) {
    const flat = z.flattenError(result.error);
    return {
      error: fail("Please check the highlighted fields.", {
        fieldErrors: flat.fieldErrors as Record<string, string[] | undefined>,
      }),
    };
  }
  return { data: result.data };
}

export function formDataToObject(formData: FormData) {
  const out: Record<string, unknown> = {};
  for (const [key, value] of formData.entries()) {
    if (value instanceof File) continue;
    if (key in out) {
      const existing = out[key];
      out[key] = Array.isArray(existing) ? [...existing, value] : [existing, value];
    } else {
      out[key] = value;
    }
  }
  return out;
}

/** Converts thrown errors (auth, database) into a friendly ActionState. */
export function toActionError(error: unknown): ActionState {
  if (error instanceof AuthorizationError) return fail(error.message);
  if (isNextControlFlow(error)) throw error;
  const message =
    typeof error === "object" && error && "message" in error
      ? String((error as { message: unknown }).message)
      : "Something went wrong. Please try again.";
  if (/row-level security|permission denied/i.test(message)) {
    return fail("You do not have permission to do that.");
  }
  if (/duplicate key/i.test(message)) {
    return fail("That record already exists.");
  }
  return fail(message);
}

/** redirect()/notFound() throw special errors that must propagate. */
function isNextControlFlow(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    typeof (error as { digest: unknown }).digest === "string" &&
    /^NEXT_(REDIRECT|NOT_FOUND|HTTP_ERROR_FALLBACK)/.test((error as { digest: string }).digest)
  );
}

export const zText = (max: number, min = 0) =>
  z
    .string()
    .trim()
    .min(min, min > 0 ? "This field is required." : undefined)
    .max(max, `Must be ${max} characters or fewer.`);

export const zOptionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Must be ${max} characters or fewer.`)
    .optional()
    .transform((value) => value ?? "");

export const zUuid = z.uuid("Invalid identifier.");

export const zOptionalUuid = z
  .union([z.uuid(), z.literal("")])
  .optional()
  .transform((value) => (value ? value : null));

export const zUrlOrEmpty = z
  .union([z.url("Enter a valid URL starting with http:// or https://"), z.literal("")])
  .optional()
  .transform((value) => (value ? value : null));
