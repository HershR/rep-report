import {
  focusManager,
  MutationCache,
  QueryClient,
} from "@tanstack/react-query";
import { AppState, type AppStateStatus } from "react-native";
import { toast } from "sonner-native";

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
        // Queries read the local database, which only changes through this
        // app's own writes - and every write invalidates or patches what it
        // touched. So an answer never goes stale by itself, and refetching on
        // every mount or focus only re-ran SQL on the JS thread (expo-sqlite
        // is synchronous). Answers that follow the clock instead carry the day
        // or week in their key (`useToday`).
        staleTime: Infinity,
        // A failed local read fails the same way again. WGER queries opt back
        // in with `shouldRetryWgerRequest`.
        retry: false,
      },
    },
  });
}

function onAppStateChange(status: AppStateStatus): void {
  focusManager.setFocused(status === "active");
}

/**
 * React Native has no window focus events, so TanStack Query never refetches
 * stale queries on return to the app. Local reads never go stale (see
 * `createQueryClient`), but WGER answers do after a day. Returns the
 * unsubscribe function.
 */
export function syncQueryFocusWithAppState(): () => void {
  const subscription = AppState.addEventListener("change", onAppStateChange);
  return () => subscription.remove();
}
