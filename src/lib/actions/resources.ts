"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authorize } from "@/lib/auth";
import { fail, ok, parseForm, toActionError, zOptionalText, zText } from "@/lib/actions/helpers";
import type { ActionState } from "@/lib/types";
import { isExternalUrl } from "@/lib/utils";

const schema = z.object({
  courseId: z.uuid("Choose a course."),
  title: zText(160, 1),
  description: zOptionalText(2000),
  fileRef: z.string().trim().max(1000).optional().default(""),
  url: z.string().trim().max(1000).optional().default(""),
  fileSize: z.coerce.number().int().min(0).optional(),
  fileType: z.string().trim().max(40).optional().default(""),
});

function detectType(ref: string, mime: string) {
  const source = `${mime} ${ref}`.toLowerCase();
  if (isExternalUrl(ref) && /youtube|youtu\.be|vimeo/.test(source)) return "video";
  if (/pdf/.test(source)) return "pdf";
  if (/video|\.mp4|\.webm|\.mov/.test(source)) return "video";
  if (/image|\.png|\.jpe?g|\.gif|\.webp|\.svg/.test(source)) return "image";
  if (/presentation|powerpoint|\.pptx?|\.key/.test(source)) return "slides";
  if (/spreadsheet|excel|\.xlsx?|\.csv/.test(source)) return "sheet";
  if (/word|\.docx?|\.odt|\.rtf|\.txt|\.md/.test(source)) return "document";
  if (/zip|compressed|\.rar|\.7z|\.tar|\.gz/.test(source)) return "archive";
  if (isExternalUrl(ref)) return "link";
  return "file";
}

export async function saveResource(_prev: ActionState | null, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(schema, formData);
  if (parsed.error) return parsed.error;
  const { courseId, title, description, fileRef, url, fileSize, fileType } = parsed.data;
  const ref = fileRef || url;
  if (!ref) return fail("Upload a file or paste a link.", { fieldErrors: { url: ["Upload a file or paste a link."] } });
  if (url && !fileRef && !isExternalUrl(url)) return fail("Links must start with http:// or https://", { fieldErrors: { url: ["Enter a valid URL."] } });
  if (fileRef && !fileRef.startsWith(`course-files/${courseId}/`)) return fail("The uploaded file does not belong to this course.");

  try {
    const { user, supabase } = await authorize(["teacher", "admin"]);
    const { error } = await supabase.from("resources").insert({
      course_id: courseId,
      uploaded_by: user.id,
      title,
      description,
      file_url: ref,
      file_type: detectType(ref, fileType),
      file_size: fileRef ? fileSize ?? null : null,
    });
    if (error) throw error;
    for (const role of ["student", "teacher", "admin"]) revalidatePath(`/${role}/resources`);
    return ok("Resource added.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function deleteResource(id: string): Promise<ActionState> {
  if (!z.uuid().safeParse(id).success) return fail("Invalid resource.");
  try {
    const { supabase } = await authorize(["teacher", "admin"]);
    const { data, error } = await supabase.from("resources").delete().eq("id", id).select("file_url").maybeSingle();
    if (error) throw error;
    if (!data) return fail("Resource not found or you cannot delete it.");
    const ref = data.file_url as string;
    if (ref.startsWith("course-files/")) {
      await supabase.storage.from("course-files").remove([ref.slice("course-files/".length)]);
    }
    for (const role of ["student", "teacher", "admin"]) revalidatePath(`/${role}/resources`);
    return ok("Resource deleted.");
  } catch (error) {
    return toActionError(error);
  }
}
