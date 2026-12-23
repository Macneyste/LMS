import { isRouteErrorResponse, Link, useRouteError } from "react-router";
import { Compass, TriangleAlert } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";

function Screen({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-5">
      <div className="max-w-sm text-center">
        <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-light text-primary [&>svg]:h-7 [&>svg]:w-7">{icon}</span>
        <h1 className="text-xl font-bold text-ink">{title}</h1>
        <p className="mt-1 text-sm text-muted">{text}</p>
        <Link to="/" className={buttonClasses({ className: "mt-6" })}>
          Go to dashboard
        </Link>
      </div>
    </main>
  );
}

export function NotFoundPage() {
  return <Screen icon={<Compass />} title="Page not found" text="The page you are looking for does not exist or has moved." />;
}

export function RouteError() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundPage />;
  return <Screen icon={<TriangleAlert />} title="Something went wrong" text="An unexpected error occurred. Reload the page or go back to your dashboard." />;
}
