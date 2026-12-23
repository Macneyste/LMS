"use client";

import { useRef, useState } from "react";
import { FileUp, Paperclip, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cn, formatBytes } from "@/lib/utils";
import { Spinner } from "./spinner";

/**
 * Uploads straight to Supabase Storage from the browser (Storage RLS decides
 * whether the path is allowed) and stores "bucket/path" in a hidden input.
 */
export function FileUpload({
  name,
  bucket,
  folder,
  accept,
  maxBytes = 50 * 1024 * 1024,
  defaultValue,
  label = "Upload a file",
  hint,
  onUploaded,
}: {
  name: string;
  bucket: string;
  folder: string;
  accept?: string;
  maxBytes?: number;
  defaultValue?: string | null;
  label?: string;
  hint?: string;
  onUploaded?: (info: { ref: string; name: string; size: number; type: string }) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(defaultValue ?? "");
  const [fileName, setFileName] = useState(defaultValue ? defaultValue.split("/").pop() ?? "" : "");
  const [size, setSize] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const upload = async (file: File) => {
    setError(null);
    if (file.size > maxBytes) {
      setError(`File is too large (max ${formatBytes(maxBytes)}).`);
      return;
    }
    setBusy(true);
    const safe = file.name.replace(/[^\w.\-]+/g, "_").slice(-80);
    const path = `${folder}/${Date.now()}-${safe}`;
    const supabase = createClient();
    const { error: uploadError } = await supabase.storage.from(bucket).upload(path, file, {
      upsert: false,
      contentType: file.type || undefined,
    });
    setBusy(false);
    if (uploadError) {
      setError(uploadError.message.includes("row-level security") ? "You are not allowed to upload here." : uploadError.message);
      return;
    }
    const ref = `${bucket}/${path}`;
    setValue(ref);
    setFileName(file.name);
    setSize(file.size);
    onUploaded?.({ ref, name: file.name, size: file.size, type: file.type });
  };

  return (
    <div>
      <input type="hidden" name={name} value={value} />
      <input
        ref={input}
        type="file"
        accept={accept}
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void upload(file);
          event.target.value = "";
        }}
      />
      {value ? (
        <div className="flex items-center gap-3 rounded-xl border border-line bg-primary-50 px-3.5 py-3">
          <Paperclip className="h-4 w-4 shrink-0 text-primary" />
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{fileName}</span>
          {size ? <span className="text-xs text-muted">{formatBytes(size)}</span> : null}
          <button
            type="button"
            onClick={() => {
              setValue("");
              setFileName("");
              setSize(null);
            }}
            aria-label="Remove file"
            className="rounded-md p-1 text-muted hover:bg-white hover:text-danger"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            const file = event.dataTransfer.files?.[0];
            if (file) void upload(file);
          }}
          className={cn(
            "flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-line-strong bg-background px-4 py-6 text-center transition-colors hover:border-primary hover:bg-primary-50",
            busy && "cursor-wait",
          )}
        >
          {busy ? <Spinner className="text-primary" /> : <FileUp className="h-5 w-5 text-primary" />}
          <span className="text-sm font-semibold text-ink">{busy ? "Uploading…" : label}</span>
          <span className="text-xs text-muted">{hint ?? `Drag & drop or browse · up to ${formatBytes(maxBytes)}`}</span>
        </button>
      )}
      {error ? <p className="mt-1.5 text-xs font-medium text-danger">{error}</p> : null}
    </div>
  );
}
