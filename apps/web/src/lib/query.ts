import { QueryClient } from "@tanstack/react-query";
import { toApiError } from "@learnova/api-client";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: true,
      retry: (count, error) => {
        const status = toApiError(error).status;
        // Never retry permission or validation failures.
        if (status >= 400 && status < 500) return false;
        return count < 2;
      },
    },
    mutations: { retry: false },
  },
});
