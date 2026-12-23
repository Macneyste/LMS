"use client";

import { useActionState, useState, useTransition } from "react";
import { KeyRound, Power, Trash2 } from "lucide-react";
import { changeUserRole, deleteUser, setUserPassword, setUserStatus, updateUser } from "@/lib/actions/users";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionState, Role } from "@/lib/types";

export function AccountPanel({
  user,
  isSelf,
}: {
  user: { id: string; full_name: string; email: string; role: Role; status: string };
  isSelf: boolean;
}) {
  const [details, detailsAction] = useActionState(updateUser, null);
  const [pw, pwAction] = useActionState(setUserPassword, null);
  const [result, setResult] = useState<ActionState | null>(null);
  const [role, setRole] = useState<Role>(user.role);
  const [pending, start] = useTransition();
  const active = user.status === "active";

  return (
    <Card className="space-y-6 p-5">
      <div>
        <p className="mb-3 text-sm font-semibold text-ink">Account details</p>
        <form action={detailsAction} className="space-y-3">
          <input type="hidden" name="id" value={user.id} />
          <FormMessage state={details} />
          <Field label="Full name" htmlFor="acc-name" errors={details?.fieldErrors?.fullName}>
            <Input id="acc-name" name="fullName" defaultValue={user.full_name} required minLength={2} maxLength={120} />
          </Field>
          <Field label="Email" htmlFor="acc-email" errors={details?.fieldErrors?.email}>
            <Input id="acc-email" name="email" type="email" defaultValue={user.email} required />
          </Field>
          <SubmitButton size="sm" pendingLabel="Saving…">
            Save details
          </SubmitButton>
        </form>
      </div>

      <div className="border-t border-line pt-5">
        <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink">
          <KeyRound className="h-4 w-4 text-muted" /> Set a new password
        </p>
        <form action={pwAction} className="space-y-3">
          <input type="hidden" name="id" value={user.id} />
          <FormMessage state={pw} />
          <Input name="password" type="text" minLength={8} required placeholder="New password" aria-label="New password" autoComplete="new-password" />
          {pw?.fieldErrors?.password ? <p className="text-xs text-danger">{pw.fieldErrors.password[0]}</p> : null}
          <SubmitButton size="sm" variant="outline" pendingLabel="Updating…">
            Update password
          </SubmitButton>
        </form>
      </div>

      {!isSelf ? (
        <div className="space-y-3 border-t border-line pt-5">
          <p className="text-sm font-semibold text-ink">Access</p>
          <FormMessage state={result} />
          <div className="flex items-end gap-2">
            <Field label="Role" htmlFor="acc-role" className="flex-1">
              <Select id="acc-role" value={role} onChange={(e) => setRole(e.target.value as Role)}>
                <option value="student">Student</option>
                <option value="teacher">Teacher</option>
                <option value="admin">Administrator</option>
              </Select>
            </Field>
            <Button
              variant="secondary"
              disabled={pending || role === user.role}
              onClick={() => {
                if (confirm(`Change this user's role to ${role}?`)) start(async () => setResult(await changeUserRole(user.id, role)));
              }}
            >
              Change
            </Button>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <Button
              variant={active ? "outline" : "primary"}
              size="sm"
              disabled={pending}
              onClick={() => {
                if (!active || confirm("Deactivate this account? The user will be signed out and blocked from signing in.")) {
                  start(async () => setResult(await setUserStatus(user.id, !active)));
                }
              }}
            >
              <Power className="h-4 w-4" /> {active ? "Deactivate" : "Reactivate"}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={pending}
              className="text-danger hover:bg-danger-light hover:text-danger"
              onClick={() => {
                if (confirm("Delete this account permanently? All of their records will be removed. This cannot be undone.")) {
                  start(async () => setResult(await deleteUser(user.id)));
                }
              }}
            >
              <Trash2 className="h-4 w-4" /> Delete
            </Button>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
