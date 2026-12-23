"use client";

import { useActionState, useRef, useState } from "react";
import { Camera, Trash2 } from "lucide-react";
import { updateProfile } from "@/lib/actions/settings";
import { createClient } from "@/lib/supabase/client";
import { Avatar } from "@/components/ui/avatar";
import { Field, Input } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { Spinner } from "@/components/ui/spinner";
import { SubmitButton } from "@/components/ui/submit-button";

export function ProfileForm({ userId, fullName, email, avatarUrl }: { userId: string; fullName: string; email: string; avatarUrl: string | null }) {
  const [state, action] = useActionState(updateProfile, null);
  const [preview, setPreview] = useState<string | null>(avatarUrl);
  const [avatarRef, setAvatarRef] = useState("");
  const [remove, setRemove] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const upload = async (file: File) => {
    setError(null);
    if (!file.type.startsWith("image/")) return setError("Choose an image file.");
    if (file.size > 2 * 1024 * 1024) return setError("Profile photos are limited to 2 MB.");
    setBusy(true);
    const ext = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "png";
    const path = `${userId}/avatar-${Date.now()}.${ext}`;
    const { error: uploadError } = await createClient().storage.from("avatars").upload(path, file, { contentType: file.type, upsert: true });
    setBusy(false);
    if (uploadError) return setError(uploadError.message);
    setAvatarRef(`avatars/${path}`);
    setRemove(false);
    setPreview(URL.createObjectURL(file));
  };

  return (
    <form action={action} className="space-y-5">
      <FormMessage state={state} />
      <input type="hidden" name="avatarRef" value={avatarRef} />
      <input type="hidden" name="removeAvatar" value={remove ? "1" : ""} />
      <div className="flex items-center gap-5">
        <div className="relative">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="" className="h-24 w-24 rounded-full object-cover ring-4 ring-primary-light" />
          ) : (
            <Avatar name={fullName} size={96} ring />
          )}
          {busy ? (
            <span className="absolute inset-0 flex items-center justify-center rounded-full bg-white/70">
              <Spinner className="h-5 w-5" />
            </span>
          ) : null}
        </div>
        <div className="space-y-2">
          <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="inline-flex h-9 items-center gap-2 rounded-[10px] bg-primary-light px-3.5 text-[13px] font-semibold text-primary hover:bg-[#e6e2ff]"
          >
            <Camera className="h-4 w-4" /> Change photo
          </button>
          {preview ? (
            <button
              type="button"
              onClick={() => {
                setPreview(null);
                setAvatarRef("");
                setRemove(true);
              }}
              className="ml-2 inline-flex h-9 items-center gap-2 rounded-[10px] px-3 text-[13px] font-semibold text-danger hover:bg-danger-light"
            >
              <Trash2 className="h-4 w-4" /> Remove
            </button>
          ) : null}
          <p className="text-xs text-muted">PNG, JPG, WEBP or GIF up to 2 MB.</p>
          {error ? <p className="text-xs font-medium text-danger">{error}</p> : null}
        </div>
      </div>
      <Field label="Full name" htmlFor="fullName" errors={state?.fieldErrors?.fullName}>
        <Input id="fullName" name="fullName" required minLength={2} maxLength={120} defaultValue={fullName} autoComplete="name" />
      </Field>
      <Field label="Email" htmlFor="email" hint="Contact an administrator to change your email address.">
        <Input id="email" value={email} readOnly disabled />
      </Field>
      <SubmitButton pendingLabel="Saving…" disabled={busy}>
        Save changes
      </SubmitButton>
    </form>
  );
}
