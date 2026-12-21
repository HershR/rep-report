import type { ExerciseSource, TrackingType } from "@/db/schema";

export type ExerciseFilters = {
  query?: string;
  categoryIds?: number[];
  equipmentIds?: number[];
  muscleIds?: number[];
  page?: number;
  limit?: number;
};

/**
 * A WGER exercise as search and the detail screen fetch it: no local id, no
 * saved state. Whether it is saved comes from the local favorite-ids query
 * (`useFavoriteWgerIds`), never from the remote result.
 */
export type RemoteExercise = {
  wgerExerciseId: number;
  name: string;
  description: string | null;
  category: string | null;
  equipment: string[];
  primaryMuscles: string[];
  secondaryMuscles: string[];
  imageUrl: string | null;
  trackingType: TrackingType;
};

/** An exercise row on the device: a saved or logged WGER exercise, or a custom one. */
export type Exercise = {
  id: string;
  wgerExerciseId: number | null;
  name: string;
  description: string | null;
  category: string | null;
  equipment: string[];
  primaryMuscles: string[];
  secondaryMuscles: string[];
  imageUrl: string | null;
  source: ExerciseSource;
  trackingType: TrackingType;
  isFavorite: boolean;
  /**
   * When a deleted custom exercise was archived: it is kept only for the
   * workouts that logged it. Null for every exercise still in use.
   */
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

/**
 * What the exercise screen shows: the local row when there is one, otherwise
 * WGER's copy. Tell them apart by `kind`, never by which fields are present.
 */
export type ExerciseDetail =
  | ({ kind: "local" } & Exercise)
  | ({ kind: "remote" } & RemoteExercise);

/** One row of search results: the WGER exercise and whether it is saved. */
export type ExerciseSearchRow = {
  exercise: RemoteExercise;
  isFavorite: boolean;
};

export type ExerciseSearchPage = {
  items: RemoteExercise[];
  total: number;
  nextPage: number | null;
};

export type ExerciseFilterOption = {
  id: number;
  name: string;
};
