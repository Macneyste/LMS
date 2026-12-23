import { useRef, useState } from "react";
import { FileUp, Paperclip, X } from "lucide-react";
import { UPLOAD_RULES } from "@learnova/constants";
import type { FileRef } from "@learnova/shared-types";
import { api, errorMessage } from "@/lib/api";
import { cn, formatBytes } from "@/lib/utils";

export type UploadPurpose = keyof typeof UPLOAD_RULES;
export type UploadedFile = Pick<FileRef, "id" | "originalName" | "size" | "mimeType">;

/**
 * Uploads to POST /files. The server checks the real file type, size and
 * permissions; the limits here only give early feedback.
 */
export function FileUpload({
  purpose,
  courseId,
  value,
  onChange,
  multiple = false,
  label = "Upload a file",
  hint,
  disabled,
}: {
  purpose: UploadPurpose;
  courseId?: string;
  value: UploadedFile[];
  onChange: (files: UploadedFile[]) => void;
  multiple?: boolean;
  label?: string;
  hint?: string;
  disabled?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rule = UPLOAD_RULES[purpose];

  const upload = async (files: File[]) => {
    setError(null);
    const added: UploadedFile[] = [];
    for (const file of files) {
      if (file.size > rule.maxBytes) {
        setError(`${file.name} is too large (max ${formatBytes(rule.maxBytes)}).`);
        continue;
      }
      try {
        setProgress(0);
        const saved = await api.files.upload(file, purpose, courseId, setProgress);
        added.push({ id: saved.id, originalName: saved.originalName, size: saved.size, mimeType: saved.mimeType });
      } catch (e) {
        setError(errorMessage(e, `${file.name} could not be uploaded.`));
      }
    }
    setProgress(null);
    if (added.length) onChange(multiple ? [...value, ...added] : added.slice(-1));
  };

  const busy = progress !== null;
  const canAdd = multiple || value.length === 0;

  return (
    <div className="space-y-2">
      <input
        ref={input}
        type="file"
        multiple={multiple}
        accept={rule.mime.join(",")}
        className="sr-only"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          if (files.length) void upload(files);
          event.target.value = "";
        }}
      />
      {value.map((file) => (
        <div key={file.id} className="flex items-center gap-3 rounded-xl border border-line bg-primary-50 px-3.5 py-3">
          <Paperclip className="h-4 w-4 shrink-0 text-primary" />
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{file.originalName}</span>
          <span className="text-xs text-muted">{formatBytes(file.size)}</span>
          {!disabled ? (
            <button
              type="button"
              onClick={() => onChange(value.filter((f) => f.id !== file.id))}
              aria-label={`Remove ${file.originalName}`}
              className="rounded-md p-1 text-muted hover:bg-white hover:text-danger"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      ))}
      {canAdd && !disabled ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            const files = Array.from(event.dataTransfer.files ?? []);
            if (files.length) void upload(multiple ? files : files.slice(0, 1));
          }}
          className={cn(
            "flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-line-strong bg-background px-4 py-6 text-center transition-colors hover:border-primary hover:bg-primary-50",
            busy && "cursor-wait",
          )}
        >
          <FileUp className="h-5 w-5 text-primary" />
          <span className="text-sm font-semibold text-ink">{busy ? `Uploading… ${progress}%` : label}</span>
          {busy ? (
            <span className="h-1.5 w-40 overflow-hidden rounded-full bg-primary-light">
              <span className="block h-full rounded-full bg-primary transition-[width]" style={{ width: `${progress}%` }} />
            </span>
          ) : (
            <span className="text-xs text-muted">{hint ?? `Drag & drop or browse · up to ${formatBytes(rule.maxBytes)}`}</span>
          )}
        </button>
      ) : null}
      {error ? <p className="text-xs font-medium text-danger">{error}</p> : null}
    </div>
  );
}

/** Link to a stored file through the authenticated, signed /files route. */
export function FileLink({ file, className }: { file: Pick<FileRef, "id" | "originalName">; className?: string }) {
  return (
    <a
      href={`/api/v1/files/${file.id}/content`}
      target="_blank"
      rel="noreferrer"
      className={cn("inline-flex items-center gap-2 rounded-xl border border-line px-3.5 py-2.5 text-sm font-medium text-primary hover:bg-primary-50", className)}
    >
      <Paperclip className="h-4 w-4" /> {file.originalName}
    </a>
  );
}
