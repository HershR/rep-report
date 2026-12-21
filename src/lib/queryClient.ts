import {
  focusManager,
  MutationCache,
  QueryClient,
} from "@tanstack/react-query";
import { AppState, type AppStateStatus } from "react-native";
import { toast } from "sonner-native";

import { WgerUnavailableError } from "@/services/wger/client";

declare module "@tanstack/react-query" {
  interface Register {
    mutationMeta: {
      /**
       * The caller reports this mutation's failures itself (a specific toast
       * or an inline message), so the generic toast stays out of the way.
       */
      handlesErrors?: true;
    };
  }
}

/**
 * Every write goes through a mutation, and most callers fire and forget. Without
 * this a failed write - a constraint, a full disk - vanished silently and the
 * screen kept showing what the user typed as if it had been saved.
 */
function createMutationCache(): MutationCache {
  return new MutationCache({
    onError: (error, _variables, _context, mutation) => {
      if (mutation.meta?.handlesErrors) return;
      console.error("Mutation failed", error);
      toast.error("Couldn't save that change", {
        description: "Please try again.",
      });
    },
  });
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    mutationCache: createMutationCache(),
    defaultOptions: {
      queries: {
        // When WGER is unreachable a retry fails the same way, only later -
        // offline used to mean ~7s of spinner before any message.
        // Everything else keeps the default backoff.
        retry: (failureCount, error) =>
          !(error instanceof WgerUnavailableError) && failureCount < 3,
      },
    },
  });
}

function onAppStateChange(status: AppStateStatus): void {
  focusManager.setFocused(status === "active");
}

/**
 * React Native has no window focus events, so TanStack Query never refetches
 * stale queries on return to the app. Coming back the next morning then showed
 * yesterday's "today" until something else invalidated it. Returns the
 * unsubscribe function.
 */
export function syncQueryFocusWithAppState(): () => void {
  const subscription = AppState.addEventListener("change", onAppStateChange);
  return () => subscription.remove();
}
