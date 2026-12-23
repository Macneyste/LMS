import { z } from "zod";
import { PAGINATION, PASSWORD_RULES } from "@learnova/constants";

export const uuid = z.uuid({ message: "Invalid id" });

export const trimmed = (max: number, label = "This field") =>
  z
    .string({ message: `${label} is required` })
    .trim()
    .min(1, `${label} is required`)
    .max(max, `${label} must be at most ${max} characters`);

/** Optional free text: empty strings become null. */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Must be at most ${max} characters`)
    .nullish()
    .transform((v) => (v ? v : null));

export const email = z
  .string({ message: "Email is required" })
  .trim()
  .toLowerCase()
  .min(1, "Email is required")
  .max(254)
  .pipe(z.email({ message: "Enter a valid email address" }));

export const password = z
  .string({ message: "Password is required" })
  .min(PASSWORD_RULES.minLength, `Use at least ${PASSWORD_RULES.minLength} characters`)
  .max(PASSWORD_RULES.maxLength, `Use at most ${PASSWORD_RULES.maxLength} characters`)
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), "Use letters and at least one number");

export const phone = z
  .string()
  .trim()
  .max(32)
  .nullish()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^[+\d][\d\s()-]{5,31}$/.test(v), "Enter a valid phone number");

/** ISO-8601 timestamp with an explicit offset, e.g. 2024-10-14T09:00:00+05:30. */
export const isoDateTime = z.iso.datetime({ offset: true, message: "Enter a valid date and time" });

/** Calendar date, YYYY-MM-DD. */
export const isoDate = z.iso.date({ message: "Enter a valid date" });

export const timezone = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .refine((tz) => {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  }, "Unknown timezone");

export const url = z.url({ message: "Enter a valid URL", protocol: /^https?$/ });

/** Optional URL where an empty string means "none". */
export const optionalUrl = z
  .union([z.literal(""), url])
  .nullish()
  .transform((v) => (v ? v : null));

export const tone = z.enum(["primary", "info", "success", "warning", "danger"]);

export const fileIds = z.array(uuid).max(10, "Attach at most 10 files").default([]);

export const paginationQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(PAGINATION.maxPageSize).default(PAGINATION.defaultPageSize),
  search: z.string().trim().max(120).optional(),
  sort: z.string().trim().max(40).optional(),
  order: z.enum(["asc", "desc"]).default("desc"),
});
export type PaginationQuery = z.infer<typeof paginationQuery>;

export const dateOrDateTime = z.union([z.iso.datetime({ offset: true }), z.iso.date()]);

export const idParam = z.object({ id: uuid });
