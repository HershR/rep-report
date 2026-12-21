import type { SearchFilterKind } from "@/features/exercises/searchFilters";
import type {
  ExerciseFilterOption,
  ExerciseSearchPage,
  RemoteExercise,
} from "@/features/exercises/types";
import { trackingTypeForCategory } from "@/features/exercises/tracking";
import {
  canonicalEquipmentName,
  canonicalMuscleName,
  muscleDisplayName,
  WGER_LANGUAGE_EN,
  wgerCategories,
  wgerEquipment,
  wgerMuscles,
} from "@/services/wger/constants";
import type {
  WgerCategory,
  WgerExerciseInfo,
  WgerExerciseInfoList,
  WgerImage,
  WgerNamedEntity,
  WgerTranslation,
} from "@/services/wger/types";

function stripHtml(input?: string | null): string | null {
  if (!input) return null;
  const text = input
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > 0 ? text : null;
}

/**
 * Names of expanded entities, in the app's vocabulary; ids WGER didn't expand
 * and nameless entries are dropped.
 */
function entityNames(
  items: readonly (WgerNamedEntity | number)[] | null | undefined,
  resolve: (entity: WgerNamedEntity) => string,
): string[] {
  return (items ?? [])
    .map((item) => (typeof item === "number" ? "" : resolve(item)))
    .filter((name) => name.length > 0);
}

/**
 * The English translation, when it has a name. The app is English-only, so an
 * exercise without one isn't shown - falling back to another language's name
 * (or "Exercise 123") put German and Spanish names in an English list.
 */
function englishTranslation(
  translations?: WgerTranslation[] | null,
): (WgerTranslation & { name: string }) | null {
  for (const entry of translations ?? []) {
    const name = entry.name?.trim();
    if (entry.language === WGER_LANGUAGE_EN && name) return { ...entry, name };
  }
  return null;
}

function categoryName(category?: WgerCategory | number | null): string | null {
  if (!category || typeof category === "number") return null;
  return category.name ?? null;
}

function imageUrl(images?: WgerImage[] | null): string | null {
  if (!images || images.length === 0) return null;
  const main = images.find((item) => item.is_main);
  return (main ?? images[0])?.image ?? null;
}

/**
 * A WGER exercise in the app's own shape, or null when WGER has no English
 * name for it.
 */
export function mapWgerExercise(
  input: WgerExerciseInfo,
): RemoteExercise | null {
  const translation = englishTranslation(input.translations);
  if (!translation) return null;
  const category = categoryName(input.category);

  return {
    wgerExerciseId: input.id,
    name: translation.name,
    description: stripHtml(translation.description),
    category,
    equipment: entityNames(input.equipment, canonicalEquipmentName),
    primaryMuscles: entityNames(input.muscles, canonicalMuscleName),
    secondaryMuscles: entityNames(input.muscles_secondary, canonicalMuscleName),
    imageUrl: imageUrl(input.images),
    trackingType: trackingTypeForCategory(category),
  };
}

/**
 * `mapWgerExercise` for input that must map, such as the dev seed's fixture:
 * an exercise with no English name throws instead of being skipped.
 */
export function mapWgerExerciseToSearchResult(
  input: WgerExerciseInfo,
): RemoteExercise {
  const exercise = mapWgerExercise(input);
  if (!exercise) {
    throw new Error(`WGER exercise ${input.id} has no English name`);
  }
  return exercise;
}

/**
 * One page of search results. Exercises without an English name are dropped,
 * but paging follows WGER's `count`, so a page can hold fewer than `limit`
 * items - or none - and still have a next page.
 */
export function mapWgerSearchResponse(
  input: WgerExerciseInfoList,
  /** The page that was asked for: WGER pages by offset and limit. */
  { page, limit }: { page: number; limit: number },
): ExerciseSearchPage {
  const total = input.count ?? 0;
  const offset = (page - 1) * limit;
  return {
    items: input.results.flatMap((result) => mapWgerExercise(result) ?? []),
    total,
    nextPage: offset + limit < total ? page + 1 : null,
  };
}

function byName(a: ExerciseFilterOption, b: ExerciseFilterOption): number {
  return a.name.localeCompare(b.name);
}

function tableOptions(
  table: Readonly<Record<number, string>>,
): ExerciseFilterOption[] {
  return Object.entries(table)
    .map(([id, name]) => ({ id: Number(id), name }))
    .sort(byName);
}

/**
 * What Search can filter on, sorted by name. The names are the same ones
 * saved exercises store, so a filter chip and an exercise's muscle list agree.
 */
export const WGER_FILTER_OPTIONS: Readonly<
  Record<SearchFilterKind, readonly ExerciseFilterOption[]>
> = {
  categoryIds: tableOptions(wgerCategories),
  equipmentIds: tableOptions(wgerEquipment),
  muscleIds: wgerMuscles
    .map((muscle) => ({ id: muscle.id, name: muscleDisplayName(muscle) }))
    .sort(byName),
};
