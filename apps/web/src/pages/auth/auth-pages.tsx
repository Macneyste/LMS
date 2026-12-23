import { useEffect, useState, type ReactNode } from "react";
import { Link, Navigate, Outlet, useNavigate, useSearchParams } from "react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, Clock, Eye, EyeOff, KeyRound, Lock, Mail, MailCheck } from "lucide-react";
import {
  activateAccountSchema,
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  verifyResetCodeSchema,
} from "@learnova/validation";
import { PASSWORD_RULES } from "@learnova/constants";
import { LogoMark } from "@/components/brand/logo";
import { ButtonLink } from "@/components/ui/button";
import { Field, Input, Toggle } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { Spinner } from "@/components/ui/spinner";
import { SubmitButton } from "@/components/ui/submit-button";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth-store";
import { err, useApiForm } from "@/lib/forms";
import { roleSegment } from "@/lib/types";
import { safeRedirectPath } from "@/lib/utils";

/** Centered card used by every sign-in screen. */
export function AuthLayout() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-5 py-10">
      <div className="w-full max-w-[420px]">
        <div className="mb-8 flex flex-col items-center gap-3">
          <LogoMark size={48} />
          <span className="text-2xl font-bold tracking-tight text-ink">Learnova</span>
        </div>
        <div className="rounded-2xl border border-line/70 bg-card p-7 shadow-card sm:p-8">
          <Outlet />
        </div>
      </div>
    </main>
  );
}

function Heading({ title, subtitle }: { title: string; subtitle: ReactNode }) {
  return (
    <>
      <h1 className="text-xl font-bold text-ink">{title}</h1>
      <p className="mb-6 mt-1 text-sm text-muted">{subtitle}</p>
    </>
  );
}

function BackToLogin() {
  return (
    <Link to="/login" className="mt-6 inline-flex items-center gap-1.5 text-[13px] font-medium text-primary hover:underline">
      <ArrowLeft className="h-4 w-4" /> Back to sign in
    </Link>
  );
}

const iconInput = "pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted";

function PasswordInput({ id, autoComplete, placeholder, ...rest }: React.ComponentProps<"input">) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Lock className={iconInput} />
      <Input id={id} type={show ? "text" : "password"} autoComplete={autoComplete} placeholder={placeholder} className="px-11" {...rest} />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        aria-label={show ? "Hide password" : "Show password"}
        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted hover:text-ink"
      >
        {show ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
      </button>
    </div>
  );
}

const PASSWORD_HINT = `At least ${PASSWORD_RULES.minLength} characters, including letters and a number.`;

const notices: Record<string, { ok: boolean; message: string }> = {
  "signed-out": { ok: true, message: "You have been signed out." },
  reset: { ok: true, message: "Your password has been updated. Please sign in." },
  activated: { ok: true, message: "Your account is active. Please sign in." },
  expired: { ok: false, message: "Your session has expired. Please sign in again." },
};

/** Development accounts are listed only in a dev build when explicitly enabled. Passwords are never shown. */
const devAccounts =
  import.meta.env.DEV && import.meta.env.VITE_SHOW_DEV_ACCOUNTS === "true"
    ? [
        { role: "Student", email: "ananya.sharma@learnova.edu" },
        { role: "Teacher", email: "mehta@learnova.edu" },
        { role: "Administrator", email: "admin@learnova.edu" },
      ]
    : [];

export function LoginPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const signIn = useAuth((s) => s.signIn);
  const status = useAuth((s) => s.status);
  const user = useAuth((s) => s.user);
  const form = useApiForm(loginSchema.pick({ email: true, password: true }), { defaultValues: { email: "", password: "" } });
  const notice = notices[params.get("notice") ?? ""];

  if (status === "authenticated" && user) return <Navigate to={`/${roleSegment(user.role)}/dashboard`} replace />;

  const onSubmit = form.submit(async ({ email, password }) => {
    const me = await signIn(email, password);
    const next = safeRedirectPath(params.get("next"), "");
    navigate(next && next.startsWith(`/${roleSegment(me.role)}/`) ? next : `/${roleSegment(me.role)}/dashboard`, { replace: true });
  });

  return (
    <>
      <Heading title="Welcome back" subtitle="Sign in to continue learning." />
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {notice && !form.status ? <FormMessage state={notice} /> : null}
        <FormMessage state={form.status} />
        <Field label="Email" htmlFor="email" errors={err(form, "email")}>
          <div className="relative">
            <Mail className={iconInput} />
            <Input id="email" type="email" autoComplete="email" placeholder="you@learnova.edu" className="pl-11" {...form.register("email")} />
          </div>
        </Field>
        <Field label="Password" htmlFor="password" errors={err(form, "password")}>
          <PasswordInput id="password" autoComplete="current-password" placeholder="Enter your password" {...form.register("password")} />
        </Field>
        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-[13px] font-medium text-primary hover:underline">
            Forgot password?
          </Link>
        </div>
        <SubmitButton className="w-full" size="lg" pending={form.formState.isSubmitting} pendingLabel="Signing in…">
          Sign in
        </SubmitButton>
      </form>
      {devAccounts.length ? (
        <details className="mt-6 rounded-xl bg-primary-50 px-4 py-3 text-[13px] text-ink-soft">
          <summary className="cursor-pointer font-semibold text-primary">Development accounts</summary>
          <ul className="mt-2 space-y-1">
            {devAccounts.map((a) => (
              <li key={a.email} className="flex justify-between gap-3">
                <span className="text-muted">{a.role}</span>
                <span className="font-medium">{a.email}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted">The password is the SEED_USER_PASSWORD value from your local .env.</p>
        </details>
      ) : null}
    </>
  );
}

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const form = useApiForm(forgotPasswordSchema, { defaultValues: { email: "" } });
  const onSubmit = form.submit(async ({ email }) => {
    await api.auth.forgotPassword(email);
    navigate(`/verify-code?email=${encodeURIComponent(email)}`);
  });
  return (
    <>
      <Heading title="Forgot password?" subtitle="Enter your email and we will send you a reset link and a 6-digit code." />
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormMessage state={form.status} />
        <Field label="Email" htmlFor="email" errors={err(form, "email")}>
          <div className="relative">
            <Mail className={iconInput} />
            <Input id="email" type="email" autoComplete="email" className="pl-11" placeholder="you@learnova.edu" {...form.register("email")} />
          </div>
        </Field>
        <SubmitButton className="w-full" size="lg" pending={form.formState.isSubmitting} pendingLabel="Sending…">
          Send reset code
        </SubmitButton>
      </form>
      <BackToLogin />
    </>
  );
}

export function VerifyCodePage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const email = params.get("email") ?? "";
  const form = useApiForm(verifyResetCodeSchema, { defaultValues: { email, code: "" } });
  const resend = useMutation({ mutationFn: () => api.auth.forgotPassword(form.getValues("email")) });
  const onSubmit = form.submit(async (values) => {
    const { resetToken } = await api.auth.verifyResetCode(values.email, values.code);
    navigate(`/reset-password?token=${encodeURIComponent(resetToken)}`, { replace: true });
  });
  return (
    <>
      <Heading title="Enter verification code" subtitle={email ? <>If an account exists for <strong className="text-ink">{email}</strong>, we sent it a 6-digit code.</> : "Enter the 6-digit code from the email we sent you."} />
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormMessage state={form.status ?? (resend.isSuccess ? { ok: true, message: "A new code is on its way." } : null)} />
        {email ? <input type="hidden" {...form.register("email")} /> : (
          <Field label="Email" htmlFor="email" errors={err(form, "email")}>
            <Input id="email" type="email" autoComplete="email" {...form.register("email")} />
          </Field>
        )}
        <Field label="Verification code" htmlFor="code" errors={err(form, "code")}>
          <div className="relative">
            <KeyRound className={iconInput} />
            <Input id="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="000000" className="pl-11 tracking-[0.4em]" {...form.register("code")} />
          </div>
        </Field>
        <SubmitButton className="w-full" size="lg" pending={form.formState.isSubmitting} pendingLabel="Checking…">
          Verify code
        </SubmitButton>
      </form>
      <button type="button" disabled={resend.isPending} onClick={() => resend.mutate()} className="mt-4 text-[13px] font-medium text-primary hover:underline disabled:text-muted">
        Resend code
      </button>
      <div>
        <BackToLogin />
      </div>
    </>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get("token") ?? undefined;
  const form = useApiForm(resetPasswordSchema, { defaultValues: { token, password: "", confirmPassword: "" } });
  const onSubmit = form.submit(async (values) => {
    await api.auth.resetPassword(values);
    navigate("/login?notice=reset", { replace: true });
  });
  if (!token) {
    return (
      <>
        <Heading title="Reset link missing" subtitle="Open the link from your email, or request a new code." />
        <ButtonLink to="/forgot-password" className="w-full" size="lg">
          Request a new code
        </ButtonLink>
        <BackToLogin />
      </>
    );
  }
  return (
    <>
      <Heading title="Set a new password" subtitle="Choose a strong password you have not used before." />
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormMessage state={form.status ?? (err(form, "code") ? { ok: false, message: err(form, "code") } : null)} />
        <Field label="New password" htmlFor="password" hint={PASSWORD_HINT} errors={err(form, "password")}>
          <PasswordInput id="password" autoComplete="new-password" {...form.register("password")} />
        </Field>
        <Field label="Confirm password" htmlFor="confirmPassword" errors={err(form, "confirmPassword")}>
          <PasswordInput id="confirmPassword" autoComplete="new-password" {...form.register("confirmPassword")} />
        </Field>
        <SubmitButton className="w-full" size="lg" pending={form.formState.isSubmitting} pendingLabel="Saving…">
          Update password
        </SubmitButton>
      </form>
      <BackToLogin />
    </>
  );
}

/** Used on /change-password and inside Settings → Account. */
export function ChangePasswordForm({ onDone }: { onDone?: () => void }) {
  const form = useApiForm(changePasswordSchema, { defaultValues: { currentPassword: "", password: "", confirmPassword: "", signOutOtherDevices: true } });
  const onSubmit = form.submit(async (values) => {
    await api.auth.changePassword(values);
    form.reset({ currentPassword: "", password: "", confirmPassword: "", signOutOtherDevices: values.signOutOtherDevices });
    onDone?.();
    return "Your password has been changed.";
  });
  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormMessage state={form.status} />
      <Field label="Current password" htmlFor="currentPassword" errors={err(form, "currentPassword")}>
        <PasswordInput id="currentPassword" autoComplete="current-password" {...form.register("currentPassword")} />
      </Field>
      <Field label="New password" htmlFor="newPassword" hint={PASSWORD_HINT} errors={err(form, "password")}>
        <PasswordInput id="newPassword" autoComplete="new-password" {...form.register("password")} />
      </Field>
      <Field label="Confirm new password" htmlFor="confirmNewPassword" errors={err(form, "confirmPassword")}>
        <PasswordInput id="confirmNewPassword" autoComplete="new-password" {...form.register("confirmPassword")} />
      </Field>
      <Toggle label="Sign out of other devices" description="Recommended if you think someone else knows your password." {...form.register("signOutOtherDevices")} />
      <SubmitButton pending={form.formState.isSubmitting} pendingLabel="Saving…">
        Change password
      </SubmitButton>
    </form>
  );
}

export function ChangePasswordPage() {
  const user = useAuth((s) => s.user);
  if (!user) return <Navigate to="/login?next=/change-password" replace />;
  return (
    <>
      <Heading title="Change password" subtitle="Enter your current password, then choose a new one." />
      <ChangePasswordForm />
      <Link to={`/${roleSegment(user.role)}/dashboard`} className="mt-6 inline-flex items-center gap-1.5 text-[13px] font-medium text-primary hover:underline">
        <ArrowLeft className="h-4 w-4" /> Back to dashboard
      </Link>
    </>
  );
}

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? undefined;
  const user = useAuth((s) => s.user);
  const bootstrap = useAuth((s) => s.bootstrap);
  const byLink = useMutation({ mutationFn: (t: string) => api.auth.verifyEmail({ token: t }) });
  const resend = useMutation({ mutationFn: api.auth.resendVerification });
  const form = useApiForm(verifyEmailSchema, { defaultValues: { code: "" } });
  const { mutate } = byLink;

  useEffect(() => {
    if (token) mutate(token);
  }, [token, mutate]);

  const onSubmit = form.submit(async ({ code }) => {
    await api.auth.verifyEmail({ code });
    await bootstrap();
    return "Your email address is verified.";
  });

  if (token) {
    return (
      <>
        <Heading title="Email verification" subtitle="Confirming your email address." />
        {byLink.isPending ? (
          <p className="flex items-center gap-2 text-sm text-muted"><Spinner /> Verifying…</p>
        ) : byLink.isError ? (
          <FormMessage state={{ ok: false, message: errorMessage(byLink.error) }} />
        ) : byLink.isSuccess ? (
          <p className="flex items-center gap-2 rounded-xl bg-success-light px-3.5 py-2.5 text-sm font-medium text-success-600">
            <CheckCircle2 className="h-4 w-4" /> Your email address is verified.
          </p>
        ) : null}
        <BackToLogin />
      </>
    );
  }

  return (
    <>
      <Heading title="Verify your email" subtitle="Enter the 6-digit code we emailed you." />
      {user?.emailVerified ? (
        <p className="flex items-center gap-2 rounded-xl bg-success-light px-3.5 py-2.5 text-sm font-medium text-success-600">
          <MailCheck className="h-4 w-4" /> {user.email} is already verified.
        </p>
      ) : !user ? (
        <>
          <p className="text-sm text-muted">Sign in first, then enter the code from your email.</p>
          <ButtonLink to="/login?next=/verify-email" className="mt-4 w-full" size="lg">Sign in</ButtonLink>
        </>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <FormMessage state={form.status ?? (resend.isSuccess ? { ok: true, message: "A new code has been sent." } : resend.isError ? { ok: false, message: errorMessage(resend.error) } : null)} />
          <Field label="Verification code" htmlFor="code" errors={err(form, "code")}>
            <div className="relative">
              <KeyRound className={iconInput} />
              <Input id="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="000000" className="pl-11 tracking-[0.4em]" {...form.register("code")} />
            </div>
          </Field>
          <SubmitButton className="w-full" size="lg" pending={form.formState.isSubmitting} pendingLabel="Verifying…">
            Verify email
          </SubmitButton>
          <button type="button" disabled={resend.isPending} onClick={() => resend.mutate()} className="text-[13px] font-medium text-primary hover:underline disabled:text-muted">
            Send a new code
          </button>
        </form>
      )}
      {user ? (
        <Link to={`/${roleSegment(user.role)}/dashboard`} className="mt-6 inline-flex items-center gap-1.5 text-[13px] font-medium text-primary hover:underline">
          <ArrowLeft className="h-4 w-4" /> Back to dashboard
        </Link>
      ) : null}
    </>
  );
}

export function SessionExpiredPage() {
  const status = useAuth((s) => s.status);
  const [params] = useSearchParams();
  if (status === "authenticated") return <Navigate to="/" replace />;
  const next = safeRedirectPath(params.get("next"), "");
  return (
    <div className="text-center">
      <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-warning-light text-warning-600">
        <Clock className="h-7 w-7" />
      </span>
      <h1 className="text-xl font-bold text-ink">Session expired</h1>
      <p className="mb-6 mt-1 text-sm text-muted">For your security you have been signed out. Sign in again to continue where you left off.</p>
      <ButtonLink to={`/login?notice=expired${next ? `&next=${encodeURIComponent(next)}` : ""}`} className="w-full" size="lg">
        Sign in again
      </ButtonLink>
    </div>
  );
}

export function ActivatePage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get("token") ?? "";
  const invitation = useQuery({ queryKey: ["invitation", token], queryFn: () => api.auth.invitation(token), enabled: token.length >= 20, retry: false });
  const form = useApiForm(activateAccountSchema, { defaultValues: { token, password: "", confirmPassword: "" } });
  const onSubmit = form.submit(async (values) => {
    await api.auth.activate(values);
    navigate("/login?notice=activated", { replace: true });
  });

  if (!token || invitation.isError) {
    return (
      <>
        <Heading title="Invitation not valid" subtitle={invitation.isError ? errorMessage(invitation.error) : "Open the activation link from your invitation email."} />
        <p className="text-sm text-muted">Ask your administrator to send a new invitation.</p>
        <BackToLogin />
      </>
    );
  }
  if (invitation.isLoading) return <p className="flex items-center gap-2 text-sm text-muted"><Spinner /> Checking your invitation…</p>;

  return (
    <>
      <Heading title={`Welcome, ${invitation.data?.firstName ?? ""}`} subtitle={<>Set a password to activate <strong className="text-ink">{invitation.data?.email}</strong>.</>} />
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormMessage state={form.status} />
        <Field label="Password" htmlFor="password" hint={PASSWORD_HINT} errors={err(form, "password")}>
          <PasswordInput id="password" autoComplete="new-password" {...form.register("password")} />
        </Field>
        <Field label="Confirm password" htmlFor="confirmPassword" errors={err(form, "confirmPassword")}>
          <PasswordInput id="confirmPassword" autoComplete="new-password" {...form.register("confirmPassword")} />
        </Field>
        <SubmitButton className="w-full" size="lg" pending={form.formState.isSubmitting} pendingLabel="Activating…">
          Activate account
        </SubmitButton>
      </form>
    </>
  );
}
