import { useQuery } from "@tanstack/react-query";

import {
  getExerciseById,
  getExerciseByWgerId,
} from "@/features/exercises/repositories/exerciseRepository";
import type {
  Exercise,
  ExerciseSearchResult,
} from "@/features/exercises/types";
import {
  getWgerExerciseById,
  shouldRetryWgerRequest,
  WGER_GC_TIME_MS,
  WGER_STALE_TIME_MS,
  WgerUnavailableError,
} from "@/services/wger/client";

export type ExerciseDetailSource = "local" | "wger";
export type ExerciseDetail = Exercise | ExerciseSearchResult;

/**
 * One exercise for the detail screen: a local row by id, or a WGER exercise by
 * its WGER id - preferring the local copy when there is one, since it opens
 * offline, carries the right favorite state and, having a local id, unlocks
 * records and charts. Only an exercise never saved or logged needs the network.
 */
export function useExerciseDetail(
  source: ExerciseDetailSource,
  exerciseId: string | undefined,
) {
  const query = useQuery({
    queryKey: ["exercise-detail", source, exerciseId],
    enabled: Boolean(exerciseId),
    queryFn: async ({ signal }): Promise<ExerciseDetail | null> => {
      if (!exerciseId) return null;
      if (source === "local") return getExerciseById(exerciseId);
      const wgerId = Number(exerciseId);
      if (!Number.isInteger(wgerId)) return null;
      const local = await getExerciseByWgerId(wgerId);
      if (local) return local;
      return getWgerExerciseById(wgerId, { signal });
    },
    // Only a WGER id can reach the network; a local read keeps the app-wide
    // defaults. Saving the exercise invalidates this key, so a long staleTime
    // never hides the local copy that unlocks records and charts.
    ...(source === "wger"
      ? {
          retry: shouldRetryWgerRequest,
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
    localExerciseId: exercise && "createdAt" in exercise ? exercise.id : null,
    isLoading: query.isLoading,
    isError: query.isError,
    isUnavailable: query.error instanceof WgerUnavailableError,
    refetch: () => {
      void query.refetch();
    },
  };
}

/** The WGER snapshot saving needs, or null for a custom exercise. */
export function toWgerSnapshot(
  exercise: ExerciseDetail,
): ExerciseSearchResult | null {
  if (exercise.wgerExerciseId === null) return null;
  return {
    id: String(exercise.wgerExerciseId),
    wgerExerciseId: exercise.wgerExerciseId,
    name: exercise.name,
    description: exercise.description,
    category: exercise.category,
    equipment: exercise.equipment,
    primaryMuscles: exercise.primaryMuscles,
    secondaryMuscles: exercise.secondaryMuscles,
    imageUrl: exercise.imageUrl,
    source: "wger",
    trackingType: exercise.trackingType,
    isFavorite: true,
  };
}
