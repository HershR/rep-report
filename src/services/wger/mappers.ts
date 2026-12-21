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

function pickTranslation(
  translations?: WgerTranslation[] | null,
): WgerTranslation | null {
  if (!translations || translations.length === 0) return null;
  const english = translations.find((entry) => entry.language === 2);
  return english ?? translations[0];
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

export function mapWgerExerciseToSearchResult(
  input: WgerExerciseInfo,
): RemoteExercise {
  const translation = pickTranslation(input.translations);
  const name =
    input.name?.trim() || translation?.name?.trim() || `Exercise ${input.id}`;
  const description = stripHtml(translation?.description ?? input.description);
  const category = categoryName(input.category);

  return {
    wgerExerciseId: input.id,
    name,
    description,
    category,
    equipment: entityNames(input.equipment, canonicalEquipmentName),
    primaryMuscles: entityNames(input.muscles, canonicalMuscleName),
    secondaryMuscles: entityNames(input.muscles_secondary, canonicalMuscleName),
    imageUrl: imageUrl(input.images),
    trackingType: trackingTypeForCategory(category),
  };
}

function getPageFromUrl(url: string | null | undefined): number | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const offsetParam = parsed.searchParams.get("offset");
    const limitParam = parsed.searchParams.get("limit");

    const offset = offsetParam ? Number(offsetParam) : 0;
    const limit = limitParam ? Number(limitParam) : 20;
    if (!Number.isFinite(offset) || !Number.isFinite(limit) || limit <= 0)
      return null;
    return Math.floor(offset / limit) + 1;
  } catch {
    return null;
  }
}

export function mapWgerSearchResponse(
  input: WgerExerciseInfoList,
): ExerciseSearchPage {
  return {
    items: input.results.map(mapWgerExerciseToSearchResult),
    total: input.count ?? 0,
    nextPage: getPageFromUrl(input.next),
    previousPage: getPageFromUrl(input.previous),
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
