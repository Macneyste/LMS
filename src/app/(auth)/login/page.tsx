import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

const demoAccounts = [
  { role: "Student", email: "ananya.sharma@learnova.edu" },
  { role: "Teacher", email: "mehta@learnova.edu" },
  { role: "Administrator", email: "admin@learnova.edu" },
];

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string; notice?: string }>;
}) {
  const { next, error, notice } = await searchParams;
  const showDemo = process.env.NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS === "true";

  return (
    <>
      <h1 className="text-xl font-bold text-ink">Welcome back</h1>
      <p className="mb-6 mt-1 text-sm text-muted">Sign in to continue learning.</p>
      <LoginForm next={next} notice={error ?? notice} />
      {showDemo ? (
        <details className="mt-6 rounded-xl bg-primary-50 px-4 py-3 text-[13px] text-ink-soft">
          <summary className="cursor-pointer font-semibold text-primary">Demo accounts</summary>
          <ul className="mt-2 space-y-1">
            {demoAccounts.map((a) => (
              <li key={a.email} className="flex justify-between gap-3">
                <span className="text-muted">{a.role}</span>
                <span className="font-medium">{a.email}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted">Password for all demo accounts: Learnova@123</p>
        </details>
      ) : null}
    </>
  );
}
