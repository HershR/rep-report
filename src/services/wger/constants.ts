/**
 * WGER's id for English in a translation's `language`. The app is
 * English-only: an exercise without an English translation isn't shown.
 */
export const WGER_LANGUAGE_EN = 2;

/**
 * Hard-coded snapshots of WGER's reference tables. They are the app's one
 * vocabulary for categories, equipment and muscles: search filters, the
 * custom-exercise form and the names stored on saved WGER exercises all come
 * from here (see the resolvers below), so the same muscle never reads
 * "Quadriceps femoris" on one exercise and "Quads" on another.
 *
 * Names are stored, not ids, so an id missing from a snapshot would lose its
 * name; a WGER entity this file doesn't know keeps WGER's own name instead.
 * Migration 0006 rewrote names stored before this vocabulary existed - extend
 * it with a new migration if a snapshot name ever changes.
 */
export const wgerCategories: Readonly<Record<number, string>> = {
  8: "Arms",
  9: "Legs",
  10: "Abs",
  11: "Chest",
  12: "Back",
  13: "Shoulders",
  14: "Calves",
  15: "Cardio",
};
export const wgerEquipment: Readonly<Record<number, string>> = {
  1: "Barbell",
  8: "Bench",
  12: "Cable machine",
  3: "Dumbbell",
  4: "Gym Mat",
  9: "Incline Bench",
  10: "Kettlebell",
  6: "Pull-up bar",
  11: "Resistance band",
  2: "SZ-Bar",
  5: "Swiss Ball",
  7: "Bodyweight",
};
export type WgerMuscleEntry = {
  id: number;
  /** WGER's Latin name. */
  name: string;
  /** WGER's English name; "" where it has none. */
  name_en: string;
};

export const wgerMuscles: readonly WgerMuscleEntry[] = [
  {
    id: 2,
    name: "Anterior deltoid",
    name_en: "Shoulders",
  },
  {
    id: 1,
    name: "Biceps brachii",
    name_en: "Biceps",
  },
  {
    id: 11,
    name: "Biceps femoris",
    name_en: "Hamstrings",
  },
  {
    id: 13,
    name: "Brachialis",
    name_en: "",
  },
  {
    id: 7,
    name: "Gastrocnemius",
    name_en: "Calves",
  },
  {
    id: 8,
    name: "Gluteus maximus",
    name_en: "Glutes",
  },
  {
    id: 12,
    name: "Latissimus dorsi",
    name_en: "Lats",
  },
  {
    id: 14,
    name: "Obliquus externus abdominis",
    name_en: "Obliques",
  },
  {
    id: 4,
    name: "Pectoralis major",
    name_en: "Chest",
  },
  {
    id: 10,
    name: "Quadriceps femoris",
    name_en: "Quads",
  },
  {
    id: 6,
    name: "Rectus abdominis",
    name_en: "Abs",
  },
  {
    id: 3,
    name: "Serratus anterior",
    name_en: "",
  },
  {
    id: 15,
    name: "Soleus",
    name_en: "",
  },
  {
    id: 9,
    name: "Trapezius",
    name_en: "Traps",
  },
  {
    id: 5,
    name: "Triceps brachii",
    name_en: "Triceps",
  },
];

/**
 * THE muscle-name resolver: WGER's English name, or the Latin one where WGER
 * has no English name ("Brachialis"). Everything that shows, filters on or
 * stores a muscle name goes through this.
 */
export function muscleDisplayName(muscle: {
  name?: string | null;
  name_en?: string | null;
}): string {
  return muscle.name_en?.trim() || muscle.name?.trim() || "";
}

const MUSCLES_BY_ID: ReadonlyMap<number, WgerMuscleEntry> = new Map(
  wgerMuscles.map((muscle) => [muscle.id, muscle]),
);

/**
 * The stored name of a muscle WGER sent: the snapshot's entry for its id when
 * there is one (WGER's live English names drift from the snapshot), WGER's own
 * names otherwise. "" when it has no name at all.
 */
export function canonicalMuscleName(muscle: {
  id: number;
  name?: string | null;
  name_en?: string | null;
}): string {
  return muscleDisplayName(MUSCLES_BY_ID.get(muscle.id) ?? muscle);
}

/**
 * The stored name of a piece of equipment WGER sent: the snapshot's name for
 * its id (WGER says "none (bodyweight exercise)" and "Incline bench" where the
 * filters say "Bodyweight" and "Incline Bench"), WGER's own name otherwise.
 */
export function canonicalEquipmentName(equipment: {
  id: number;
  name?: string | null;
}): string {
  return wgerEquipment[equipment.id] ?? equipment.name?.trim() ?? "";
}
