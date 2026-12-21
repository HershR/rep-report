import type { ExerciseFilters } from "@/features/exercises/types";

export type {
  WgerCategory,
  WgerExerciseInfo,
  WgerExerciseInfoList,
  WgerImage,
  WgerNamedEntity,
  WgerTranslation,
} from "@/services/wger/schemas";

export type WgerExerciseSearchRequest = ExerciseFilters;
