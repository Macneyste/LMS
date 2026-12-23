import { LogoMark } from "@/components/brand/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-5 py-10">
      <div className="w-full max-w-[420px]">
        <div className="mb-8 flex flex-col items-center gap-3">
          <LogoMark size={48} />
          <span className="text-2xl font-bold tracking-tight text-ink">Learnova</span>
        </div>
        <div className="rounded-2xl border border-line/70 bg-card p-7 shadow-card sm:p-8">{children}</div>
      </div>
    </main>
  );
}
