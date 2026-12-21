import { useQuery } from "@tanstack/react-query";

import { exerciseKeys } from "@/features/exercises/queryKeys";
import {
  getExerciseById,
  getExerciseByWgerId,
} from "@/features/exercises/repositories/exerciseRepository";
import type { ExerciseDetail } from "@/features/exercises/types";
import { localExerciseIdOf } from "@/features/exercises/utils/exerciseDetail";
import {
  getWgerExerciseById,
  shouldRetryWgerRequest,
  WGER_GC_TIME_MS,
  WGER_STALE_TIME_MS,
  WgerUnavailableError,
  wgerRetryDelay,
} from "@/services/wger/client";

export type ExerciseDetailSource = "local" | "wger";

async function fetchExerciseDetail(
  source: ExerciseDetailSource,
  exerciseId: string,
  signal: AbortSignal,
): Promise<ExerciseDetail | null> {
  if (source === "local") {
    const local = await getExerciseById(exerciseId);
    return local ? { kind: "local", ...local } : null;
  }
  const wgerId = Number(exerciseId);
  if (!Number.isInteger(wgerId)) return null;
  const local = await getExerciseByWgerId(wgerId);
  if (local) return { kind: "local", ...local };
  const remote = await getWgerExerciseById(wgerId, { signal });
  return remote ? { kind: "remote", ...remote } : null;
}

/**
 * One exercise for the detail screen: a local row by id, or a WGER exercise by
 * its WGER id - preferring the local copy when there is one, since it opens
 * offline and, having a local id, unlocks records and charts. Only an exercise
 * never saved or logged needs the network.
 */
export function useExerciseDetail(
  source: ExerciseDetailSource,
  exerciseId: string | undefined,
) {
  const query = useQuery({
    queryKey: exerciseKeys.detail(source, exerciseId),
    enabled: Boolean(exerciseId),
    queryFn: ({ signal }) =>
      exerciseId ? fetchExerciseDetail(source, exerciseId, signal) : null,
    // Only a WGER id can reach the network; a local read keeps the app-wide
    // defaults. Saving the exercise invalidates this key, so a long staleTime
    // never hides the local copy that unlocks records and charts.
    ...(source === "wger"
      ? {
          retry: shouldRetryWgerRequest,
          retryDelay: wgerRetryDelay,
          staleTime: WGER_STALE_TIME_MS,
          gcTime: WGER_GC_TIME_MS,
        }
      : {}),
  });

  const exercise = query.data ?? null;
  return {
    exercise,
    /**
     * The local row id, when this exercise has one. History, records and
     * charts all hang off it - gating them on the `source` route param instead
     * hid them for any saved exercise opened from Search.
     */
    localExerciseId: localExerciseIdOf(exercise),
    isLoading: query.isLoading,
    isError: query.isError,
    isUnavailable: query.error instanceof WgerUnavailableError,
    refetch: () => {
      void query.refetch();
    },
  };
}
