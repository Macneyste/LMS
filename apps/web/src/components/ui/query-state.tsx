import type { ReactNode } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { AlertCircle } from "lucide-react";
import { errorMessage } from "@/lib/api";
import { Button } from "./button";
import { Card } from "./card";
import { EmptyState } from "./empty-state";
import { Spinner } from "./spinner";

export function PageLoader({ label = "Loading…" }: { label?: string }) {
  return (
    <div role="status" className="flex min-h-[40vh] items-center justify-center gap-2 text-sm text-muted">
      <Spinner className="text-primary" /> {label}
    </div>
  );
}

export function ErrorCard({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <Card className="p-5">
      <EmptyState
        icon={<AlertCircle />}
        title="This could not be loaded"
        description={errorMessage(error)}
        action={onRetry ? <Button variant="outline" size="sm" onClick={onRetry}>Try again</Button> : undefined}
      />
    </Card>
  );
}

/** Render loading / error states for a query and the content once data has arrived. */
export function QueryState<T>({ query, children, loader }: { query: UseQueryResult<T>; children: (data: T) => ReactNode; loader?: ReactNode }) {
  if (query.isPending) return <>{loader ?? <PageLoader />}</>;
  if (query.isError) return <ErrorCard error={query.error} onRetry={() => void query.refetch()} />;
  return <>{children(query.data)}</>;
}
