import {
  isHeavier,
  WEIGHT_EPSILON_KG,
} from "@/features/personal-records/compare";
import type {
  EstimatedOneRepMaxEntry,
  ExercisePersonalRecords,
  ExerciseSessionPoint,
  PersonalRecordEntry,
} from "@/features/personal-records/types";

/**
 * The personal-record rules, in one place: the Records screen, the exercise
 * screen, the progress chart and the live "New PR!" toast all read them, so a
 * toast can never announce a record the Records screen then doesn't show.
 *
 * Callers pass working sets only (completed, not warmups) of one exercise that
 * isn't duration-tracked; which sets count beyond that is decided here.
 */

/** Weight and reps of a logged set; weight in kg, `null` when left blank. */
export type PrSet = {
  weight: number | null;
  reps: number | null;
};

/** A working set from a finished session. */
export type RecordSet = PrSet & {
  workoutSessionId: string;
  /** The session's completedAt (UTC ISO). */
  achievedAt: string;
};

type WeightedSet = { weight: number; reps: number };

/**
 * Epley overestimates badly past about a dozen reps (a 30-rep calf raise would
 * dominate), so reps beyond this count as this many.
 */
export const E1RM_MAX_REPS = 12;

function hasReps(set: PrSet): set is PrSet & { reps: number } {
  return set.reps !== null && set.reps >= 1;
}

/**
 * Counts toward weight records: some weight and at least one rep. A failed
 * 0-rep attempt isn't a lift, and 0 kg is bodyweight, not a "heaviest 0".
 */
function isWeightedSet(set: PrSet): set is PrSet & WeightedSet {
  return set.weight !== null && set.weight > 0 && hasReps(set);
}

/** Reps with no weight logged - pull-ups, push-ups, planks done for reps. */
function isBodyweightSet(set: PrSet): set is PrSet & { reps: number } {
  return (set.weight === null || set.weight <= 0) && hasReps(set);
}

/** Epley estimate in kg; a true single is its own max (no +3.3% skew). */
export function estimateOneRepMax(weightKg: number, reps: number): number {
  if (reps <= 1) return weightKg;
  return weightKg * (1 + Math.min(reps, E1RM_MAX_REPS) / 30);
}

/**
 * Whether `candidate` takes the heaviest-set record from `best`: heavier, or
 * the same weight for more reps (100 × 5 beats 100 × 3).
 */
export function beatsHeaviest(
  candidate: WeightedSet,
  best: WeightedSet | null,
): boolean {
  if (best === null) return true;
  if (isHeavier(candidate.weight, best.weight)) return true;
  const sameWeight =
    Math.abs(candidate.weight - best.weight) <= WEIGHT_EPSILON_KG;
  return sameWeight && candidate.reps > best.reps;
}

function entry(
  set: RecordSet,
  volume: number | null = null,
): PersonalRecordEntry {
  return {
    weight: set.weight,
    reps: set.reps,
    volume,
    achievedAt: set.achievedAt,
    workoutSessionId: set.workoutSessionId,
  };
}

/** Every record for one exercise; `null` fields mean nothing qualifies. */
export function computeRecords(
  exerciseId: string,
  sets: RecordSet[],
): ExercisePersonalRecords {
  let heaviestWeight: PersonalRecordEntry | null = null;
  let heaviestSet: WeightedSet | null = null;
  let bestSetVolume: PersonalRecordEntry | null = null;
  let mostReps: PersonalRecordEntry | null = null;
  let bestEstimated1RM: EstimatedOneRepMaxEntry | null = null;
  const sessionVolumes = new Map<
    string,
    { volume: number; achievedAt: string }
  >();

  // Oldest first, so a tie keeps the date it was first achieved.
  const chronological = [...sets].sort((a, b) =>
    a.achievedAt.localeCompare(b.achievedAt),
  );

  for (const set of chronological) {
    if (isBodyweightSet(set)) {
      if (mostReps === null || set.reps > (mostReps.reps ?? 0)) {
        mostReps = entry(set);
      }
      continue;
    }
    if (!isWeightedSet(set)) continue;

    if (beatsHeaviest(set, heaviestSet)) {
      heaviestSet = { weight: set.weight, reps: set.reps };
      heaviestWeight = entry(set);
    }

    const volume = set.weight * set.reps;
    if (bestSetVolume === null || volume > (bestSetVolume.volume ?? 0)) {
      bestSetVolume = entry(set, volume);
    }

    const e1rm = estimateOneRepMax(set.weight, set.reps);
    if (
      bestEstimated1RM === null ||
      e1rm > bestEstimated1RM.estimatedOneRepMaxKg
    ) {
      bestEstimated1RM = { ...entry(set), estimatedOneRepMaxKg: e1rm };
    }

    // Keyed by session, so the same exercise logged twice in one workout adds
    // up into that workout's total.
    const sessionVolume = sessionVolumes.get(set.workoutSessionId);
    if (sessionVolume) {
      sessionVolume.volume += volume;
    } else {
      sessionVolumes.set(set.workoutSessionId, {
        volume,
        achievedAt: set.achievedAt,
      });
    }
  }

  let bestSessionVolume: PersonalRecordEntry | null = null;
  for (const [workoutSessionId, session] of sessionVolumes) {
    if (
      bestSessionVolume === null ||
      session.volume > (bestSessionVolume.volume ?? 0)
    ) {
      bestSessionVolume = {
        weight: null,
        reps: null,
        volume: session.volume,
        achievedAt: session.achievedAt,
        workoutSessionId,
      };
    }
  }

  return {
    exerciseId,
    heaviestWeight,
    bestSetVolume,
    bestSessionVolume,
    mostReps,
    bestEstimated1RM,
  };
}

export function hasAnyRecord(records: ExercisePersonalRecords): boolean {
  return Boolean(
    records.heaviestWeight ||
    records.bestSetVolume ||
    records.bestSessionVolume ||
    records.mostReps ||
    records.bestEstimated1RM,
  );
}

/**
 * One point per finished session, oldest first. A metric a session has
 * nothing for stays 0 - the chart drops those rather than plotting them.
 */
export function computeSessionSeries(
  sets: RecordSet[],
): ExerciseSessionPoint[] {
  const bySession = new Map<string, ExerciseSessionPoint>();
  for (const set of sets) {
    const t = Date.parse(set.achievedAt);
    if (Number.isNaN(t)) continue;
    const point = bySession.get(set.workoutSessionId) ?? {
      t,
      maxWeightKg: 0,
      sessionVolumeKg: 0,
      maxEpleyKg: 0,
      maxBodyweightReps: 0,
    };
    if (isWeightedSet(set)) {
      point.maxWeightKg = Math.max(point.maxWeightKg, set.weight);
      point.sessionVolumeKg += set.weight * set.reps;
      point.maxEpleyKg = Math.max(
        point.maxEpleyKg,
        estimateOneRepMax(set.weight, set.reps),
      );
    } else if (isBodyweightSet(set)) {
      point.maxBodyweightReps = Math.max(point.maxBodyweightReps, set.reps);
    }
    bySession.set(set.workoutSessionId, point);
  }
  return [...bySession.values()].sort((a, b) => a.t - b.t);
}

export type SetPrFlags = { isWeightPr: boolean; isRepsPr: boolean };

/**
 * Whether a just-completed set sets a new record.
 *
 * - `history`: records from finished workouts only. With no record of the
 *   set's kind yet there's nothing to beat, so a beginner's first workout
 *   doesn't toast on every set.
 * - `sessionSets`: the running workout's other completed working sets of the
 *   same exercise, across every block of it, so logging the exercise twice
 *   doesn't celebrate the same lift twice.
 *
 * Weighted sets compete for the heaviest set (more reps only count at the
 * same weight); bodyweight sets compete on reps. A light back-off set is
 * neither, however many reps it has.
 */
export function detectSetPr(input: {
  target: PrSet;
  sessionSets: PrSet[];
  history: Pick<ExercisePersonalRecords, "heaviestWeight" | "mostReps"> | null;
}): SetPrFlags | null {
  const { target, sessionSets, history } = input;

  if (isWeightedSet(target)) {
    const record = history?.heaviestWeight;
    if (!record || !isWeightedSet(record)) return null;
    let best: WeightedSet = { weight: record.weight, reps: record.reps };
    for (const set of sessionSets) {
      if (isWeightedSet(set) && beatsHeaviest(set, best)) {
        best = { weight: set.weight, reps: set.reps };
      }
    }
    if (!beatsHeaviest(target, best)) return null;
    const heavier = isHeavier(target.weight, best.weight);
    return { isWeightPr: true, isRepsPr: !heavier };
  }

  if (isBodyweightSet(target)) {
    const record = history?.mostReps;
    if (!record || record.reps === null) return null;
    let best = record.reps;
    for (const set of sessionSets) {
      if (isBodyweightSet(set)) best = Math.max(best, set.reps);
    }
    return target.reps > best ? { isWeightPr: false, isRepsPr: true } : null;
  }

  return null;
}
