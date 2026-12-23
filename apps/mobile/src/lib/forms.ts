import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm, type FieldValues, type Path, type UseFormProps, type UseFormReturn } from "react-hook-form";
import type { z } from "zod";
import { errorMessage, fieldErrors } from "./api";

type AnySchema = z.ZodType<FieldValues, FieldValues>;

export interface FormStatus {
  ok: boolean;
  message: string;
}

export interface ApiForm<TIn extends FieldValues, TOut> extends UseFormReturn<TIn, unknown, TOut> {
  status: FormStatus | null;
  setStatus(state: FormStatus | null): void;
  submit(handler: (values: TOut) => Promise<string | void>): () => Promise<void>;
}

/** React Hook Form + Zod with the API's 422 field errors mapped onto inputs (same contract as the web app). */
export function useApiForm<S extends AnySchema>(
  schema: S,
  options: Omit<UseFormProps<z.input<S>, unknown, z.output<S>>, "resolver"> = {},
): ApiForm<z.input<S>, z.output<S>> {
  const form = useForm<z.input<S>, unknown, z.output<S>>({ mode: "onTouched", ...options, resolver: zodResolver(schema as never) as never });
  const [status, setStatus] = useState<FormStatus | null>(null);

  const submit: ApiForm<z.input<S>, z.output<S>>["submit"] = (handler) =>
    form.handleSubmit(async (values) => {
      setStatus(null);
      try {
        const message = await handler(values);
        if (message) setStatus({ ok: true, message });
      } catch (error) {
        const fields = fieldErrors(error);
        const names = Object.keys(fields);
        for (const name of names) form.setError(name as Path<z.input<S>>, { type: "server", message: fields[name] });
        setStatus({ ok: false, message: names.length ? "Please correct the highlighted fields." : errorMessage(error) });
      }
    });

  return Object.assign(form, { status, setStatus, submit });
}

export function err(form: { formState: { errors: Record<string, unknown> } }, name: string): string | undefined {
  const node = name.split(".").reduce<unknown>((acc, key) => (acc as Record<string, unknown> | undefined)?.[key], form.formState.errors);
  return (node as { message?: string } | undefined)?.message;
}
