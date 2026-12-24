import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FolderOpen, Pencil, Trash2 } from "lucide-react";
import type { CourseCategory } from "@learnova/shared-types";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { QueryState } from "@/components/ui/query-state";
import { SubmitButton } from "@/components/ui/submit-button";
import { api, errorMessage, fieldErrors } from "@/lib/api";
import type { ActionState } from "@/lib/types";

const KEY = ["courses", "categories"];

function AddCategory() {
  const qc = useQueryClient();
  const [state, setState] = useState<ActionState | null>(null);
  const add = useMutation({
    mutationFn: (body: { name: string; description: string | null }) => api.courses.createCategory(body),
    onSuccess: (c) => {
      setState({ ok: true, message: `${c.name} added.` });
      void qc.invalidateQueries({ queryKey: KEY });
    },
    onError: (e) => setState({ ok: false, message: errorMessage(e) }),
  });
  const errors = fieldErrors(add.error);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const d = new FormData(form);
        const name = String(d.get("name") ?? "").trim();
        if (!name) return setState({ ok: false, message: "Enter a category name." });
        add.mutate({ name, description: String(d.get("description") ?? "").trim() || null }, { onSuccess: () => form.reset() });
      }}
    >
      <FormMessage state={state} />
      <Field label="Name" htmlFor="category-name" errors={errors.name}>
        <Input id="category-name" name="name" maxLength={120} required placeholder="e.g. Computer Science" />
      </Field>
      <Field label="Description" htmlFor="category-description" hint="Optional" errors={errors.description}>
        <Input id="category-description" name="description" maxLength={500} />
      </Field>
      <SubmitButton pending={add.isPending} pendingLabel="Adding…">
        Add category
      </SubmitButton>
    </form>
  );
}

function CategoryRow({ category }: { category: CourseCategory }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const courses = category._count?.courses ?? 0;
  const done = () => {
    setError(null);
    setEditing(false);
    void qc.invalidateQueries({ queryKey: KEY });
    void qc.invalidateQueries({ queryKey: ["courses"] });
  };
  const rename = useMutation({ mutationFn: (name: string) => api.courses.updateCategory(category.id, { name }), onSuccess: done, onError: (e) => setError(errorMessage(e)) });
  const remove = useMutation({ mutationFn: () => api.courses.removeCategory(category.id), onSuccess: done, onError: (e) => setError(errorMessage(e)) });

  return (
    <div className="rounded-xl p-3">
      {editing ? (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const name = String(new FormData(e.currentTarget).get("name") ?? "").trim();
            if (name && name !== category.name) rename.mutate(name);
            else setEditing(false);
          }}
        >
          <Input name="name" aria-label={`New name for ${category.name}`} defaultValue={category.name} maxLength={120} autoFocus className="h-10 min-w-0 flex-1" />
          <SubmitButton pending={rename.isPending} pendingLabel="Saving…" className="h-10">
            Save
          </SubmitButton>
          <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(false)}>
            Cancel
          </Button>
        </form>
      ) : (
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-light text-primary">
            <FolderOpen className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-ink">{category.name}</p>
            <p className="truncate text-xs text-muted">
              {courses} course{courses === 1 ? "" : "s"}
              {category.description ? ` · ${category.description}` : ""}
            </p>
          </div>
          <Button size="sm" variant="ghost" aria-label={`Rename ${category.name}`} onClick={() => setEditing(true)}>
            <Pencil className="h-4 w-4" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label={`Delete ${category.name}`}
            className="text-danger hover:bg-danger-light hover:text-danger"
            disabled={remove.isPending}
            onClick={() => {
              const note = courses ? ` Its ${courses} course${courses === 1 ? "" : "s"} keep all their data and become uncategorised.` : "";
              if (window.confirm(`Delete ${category.name}?${note}`)) remove.mutate();
            }}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      )}
      {error ? <p className="mt-2 text-xs font-medium text-danger">{error}</p> : null}
    </div>
  );
}

export function CourseCategoriesPage() {
  const categories = useQuery({ queryKey: KEY, queryFn: api.courses.categories });
  return (
    <>
      <PageHeader title="Course Categories" subtitle="Group courses so students and staff can find them" backHref="/admin/courses" />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <QueryState query={categories}>
            {(list) =>
              list.length === 0 ? (
                <EmptyState icon={<FolderOpen />} title="No categories yet" description="Add the first one with the form." />
              ) : (
                <Card className="divide-y divide-line/70 p-2">
                  {list.map((c) => (
                    <CategoryRow key={c.id} category={c} />
                  ))}
                </Card>
              )
            }
          </QueryState>
        </div>
        <Card className="h-fit p-5">
          <CardHeader title="New Category" />
          <div className="mt-4">
            <AddCategory />
          </div>
        </Card>
      </div>
    </>
  );
}
