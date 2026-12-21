import * as client from "@/db/client";
import { isDurationTracked } from "@/features/exercises/tracking";
import {
  computeRecords,
  hasAnyRecord,
} from "@/features/personal-records/prRules";
import {
  RECORD_CANDIDATES_SQL,
  summarizeRecordCandidates,
  type RecordCandidateRow,
} from "@/features/personal-records/recordCandidates";
import {
  getAllPersonalRecords,
  getExercisePersonalRecords,
} from "@/features/personal-records/repositories/personalRecordsRepository";
import type { ExercisePersonalRecordsSummary } from "@/features/personal-records/types";

import type { TestDrizzle } from "../../helpers/expoDrizzle";

// The repository runs unchanged on node:sqlite with the real migrations.
jest.mock("@/db/client", () =>
  jest
    .requireActual<
      typeof import("../../helpers/expoDrizzle")
    >("../../helpers/expoDrizzle")
    .createTestDrizzle(),
);

const { executor, statementCount } = client as unknown as TestDrizzle;

/**
 * `RECORD_CANDIDATES_SQL` only narrows: whatever it keeps, `computeRecords`
 * must reach the same records as it does over every qualifying set. The
 * reference below is the Records list as it was computed before - every
 * completed, non-warmup set of a finished workout, in the order they were
 * logged - run against the real schema.
 */
const EVERY_QUALIFYING_SET_SQL = `
SELECT
  wse.exercise_id AS exerciseId,
  e.name AS exerciseName,
  e.category AS exerciseCategory,
  e.tracking_type AS trackingType,
  ws.id AS workoutSessionId,
  ws.completed_at AS achievedAt,
  s.weight AS weight,
  s.reps AS reps
FROM workout_sets s
JOIN workout_session_exercises wse ON wse.id = s.workout_session_exercise_id
JOIN workout_sessions ws ON ws.id = wse.workout_session_id
JOIN exercises e ON e.id = wse.exercise_id
WHERE ws.status = 'completed'
  AND ws.completed_at IS NOT NULL
  AND s.is_completed = 1
  AND s.set_type <> 'warmup'
ORDER BY ws.completed_at, ws.id, wse.order_index, wse.id, s.order_index, s.id
`;

const T = "2026-01-01T00:00:00.000Z";

beforeEach(() => {
  // Sessions cascade to their exercises and sets; exercises are restricted
  // while referenced, so they go last.
  executor.exec("DELETE FROM workout_sessions; DELETE FROM exercises;");
});

function referenceRecords(): ExercisePersonalRecordsSummary[] {
  const rows = executor.all<RecordCandidateRow>(EVERY_QUALIFYING_SET_SQL);
  const byExercise = new Map<string, RecordCandidateRow[]>();
  for (const row of rows) {
    byExercise.set(row.exerciseId, [
      ...(byExercise.get(row.exerciseId) ?? []),
      row,
    ]);
  }
  const summaries: ExercisePersonalRecordsSummary[] = [];
  for (const [exerciseId, sets] of byExercise) {
    if (isDurationTracked(sets[0].trackingType)) continue;
    const records = computeRecords(exerciseId, sets);
    if (!hasAnyRecord(records)) continue;
    summaries.push({
      ...records,
      exerciseName: sets[0].exerciseName,
      exerciseCategory: sets[0].exerciseCategory,
    });
  }
  return summaries.sort((a, b) => a.exerciseName.localeCompare(b.exerciseName));
}

function candidates(): RecordCandidateRow[] {
  return executor.all<RecordCandidateRow>(RECORD_CANDIDATES_SQL);
}

function countQualifyingSets(): number {
  return executor.all(EVERY_QUALIFYING_SET_SQL).length;
}

// --- Fixtures ---------------------------------------------------------------

type SetSpec = {
  weight?: number | null;
  reps?: number | null;
  completed?: boolean;
  setType?: "normal" | "warmup" | "drop" | "failure";
};

let rowCounter = 0;
const nextId = (prefix: string) => `${prefix}-${++rowCounter}`;

function addExercise(
  id: string,
  trackingType: "weight_reps" | "duration_distance" = "weight_reps",
  category: string | null = null,
) {
  executor.run(
    `INSERT INTO exercises (id, name, category, source, tracking_type, created_at, updated_at)
     VALUES (?, ?, ?, 'custom', ?, ?, ?)`,
    [id, `Exercise ${id}`, category, trackingType, T, T],
  );
}

function addSession(
  completedAt: string | null,
  status: "completed" | "cancelled" | "active" = "completed",
  id = nextId("session"),
): string {
  executor.run(
    `INSERT INTO workout_sessions (id, name, started_at, completed_at, status, created_at, updated_at)
     VALUES (?, 'Workout', ?, ?, ?, ?, ?)`,
    [id, completedAt ?? T, completedAt, status, T, T],
  );
  return id;
}

function addBlock(
  sessionId: string,
  exerciseId: string,
  orderIndex: number,
  sets: SetSpec[],
) {
  const blockId = nextId("wse");
  executor.run(
    `INSERT INTO workout_session_exercises (id, workout_session_id, exercise_id, order_index, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [blockId, sessionId, exerciseId, orderIndex, T, T],
  );
  sets.forEach((set, index) => {
    executor.run(
      `INSERT INTO workout_sets (id, workout_session_exercise_id, order_index, reps, weight, is_completed, set_type, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        nextId("set"),
        blockId,
        index,
        set.reps === undefined ? 5 : set.reps,
        set.weight === undefined ? null : set.weight,
        set.completed === false ? 0 : 1,
        set.setType ?? "normal",
        T,
        T,
      ],
    );
  });
}

const day = (n: number) =>
  new Date(Date.UTC(2026, 0, 1) + n * 86_400_000).toISOString();

// --- Tests ------------------------------------------------------------------

test("matches the rules over every set, on the edge cases they exist for", async () => {
  addExercise("bench");
  addExercise("pullup");
  addExercise("run", "duration_distance", "Cardio");
  addExercise("calf");

  // Day 1: the 100 × 5 that stands as the heaviest, a heavier warm-up and an
  // unticked 120 that don't count, and a 0-rep attempt.
  const first = addSession(day(1));
  addBlock(first, "bench", 0, [
    { weight: 130, reps: 1, setType: "warmup" },
    { weight: 100, reps: 5 },
    { weight: 120, reps: 3, completed: false },
    { weight: 200, reps: 0 },
  ]);
  addBlock(first, "pullup", 1, [
    { weight: null, reps: 12 },
    { weight: 0, reps: 12 },
  ]);
  // A cardio exercise logged with reps never gets records.
  addBlock(first, "run", 2, [{ weight: 10, reps: 5 }]);

  // Day 2: 100 × 5 again, re-entered through lb - float noise, not a record;
  // the same exercise twice in one workout adds up into its session volume.
  const second = addSession(day(2));
  addBlock(second, "bench", 0, [{ weight: 100.0012, reps: 5 }]);
  addBlock(second, "bench", 1, [{ weight: 99.9988, reps: 5 }]);
  addBlock(second, "pullup", 2, [{ weight: null, reps: 12 }]);
  addBlock(second, "calf", 3, [
    { weight: 100, reps: 5 },
    { weight: 60, reps: 30 },
  ]);

  // Heavier lifts in a cancelled and an active workout never count.
  const cancelled = addSession(day(3), "cancelled");
  addBlock(cancelled, "bench", 0, [{ weight: 150, reps: 5 }]);
  const active = addSession(null, "active");
  addBlock(active, "pullup", 0, [{ weight: null, reps: 40 }]);

  const before = statementCount();
  const records = await getAllPersonalRecords();
  expect(statementCount() - before).toBe(1);
  expect(records).toEqual(referenceRecords());

  expect(records.map((record) => record.exerciseId)).toEqual([
    "bench",
    "calf",
    "pullup",
  ]);
  const [bench, calf, pullup] = records;
  expect(bench.heaviestWeight).toMatchObject({
    weight: 100,
    reps: 5,
    workoutSessionId: first,
  });
  expect(bench.bestSessionVolume).toMatchObject({ workoutSessionId: second });
  expect(bench.mostReps).toBeNull();
  // The first 12 logged, with no weight entered.
  expect(pullup.mostReps).toMatchObject({
    weight: null,
    reps: 12,
    workoutSessionId: first,
  });
  expect(pullup.heaviestWeight).toBeNull();
  expect(calf.bestEstimated1RM).toMatchObject({ weight: 100, reps: 5 });
});

test("a session-volume tie keeps the earlier session", () => {
  addExercise("row");
  const earlier = addSession(day(1));
  addBlock(earlier, "row", 0, [
    { weight: 50, reps: 10 },
    { weight: 50, reps: 10 },
  ]);
  const later = addSession(day(2));
  addBlock(later, "row", 0, [{ weight: 100, reps: 10 }]);

  const records = summarizeRecordCandidates(candidates());
  expect(records).toEqual(referenceRecords());
  expect(records[0].bestSessionVolume).toMatchObject({
    volume: 1000,
    workoutSessionId: earlier,
  });
});

test("a long history comes back as a handful of candidates", () => {
  addExercise("squat");
  for (let n = 0; n < 100; n += 1) {
    const session = addSession(day(n));
    addBlock(session, "squat", 0, [
      { weight: 40, reps: 5, setType: "warmup" },
      ...Array.from({ length: 5 }, () => ({ weight: 60 + n * 2.5, reps: 5 })),
    ]);
  }

  expect(countQualifyingSets()).toBe(500);
  // The last session's five sets: heaviest, best volume and best session.
  expect(candidates()).toHaveLength(5);
  expect(summarizeRecordCandidates(candidates())).toEqual(referenceRecords());
});

/** Small deterministic PRNG (mulberry32), so a failure reproduces. */
function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Plate weights in kg, values that went through lb and back (60.0012,
// 102.0583 = 225 lb), and bodyweight entries (null, 0).
const WEIGHTS = [
  null,
  0,
  20,
  40,
  59.9988,
  60,
  60.0012,
  61.235,
  80,
  100,
  100.0004,
  102.0583,
  102.5,
  140,
];
const REPS = [null, 0, 1, 1, 3, 5, 5, 5, 8, 10, 12, 13, 15, 30];
const SET_TYPES = ["normal", "normal", "normal", "warmup", "drop", "failure"];
const STATUSES = [
  "completed",
  "completed",
  "completed",
  "completed",
  "cancelled",
];

test.each(Array.from({ length: 30 }, (_, seed) => seed + 1))(
  "matches the rules over every set on random history (seed %i)",
  async (seed) => {
    const next = random(seed);
    const pick = <V>(values: readonly V[]): V =>
      values[Math.floor(next() * values.length)];

    const exerciseIds = ["a", "b", "c", "d", "e", "f"];
    exerciseIds.forEach((id) => addExercise(id));
    addExercise("cardio", "duration_distance", "Cardio");
    const allExercises = [...exerciseIds, "cardio"];

    for (let n = 0; n < 40; n += 1) {
      const status = pick(STATUSES) as "completed" | "cancelled";
      // Now and then two workouts finish at the same instant.
      const completedAt = next() < 0.1 ? day(n - 1) : day(n);
      const session = addSession(next() < 0.03 ? null : completedAt, status);
      const blocks = 1 + Math.floor(next() * 4);
      for (let block = 0; block < blocks; block += 1) {
        const sets = Array.from(
          { length: 1 + Math.floor(next() * 6) },
          (): SetSpec => ({
            weight: pick(WEIGHTS),
            reps: pick(REPS),
            completed: next() < 0.85,
            setType: pick(SET_TYPES) as SetSpec["setType"],
          }),
        );
        addBlock(session, pick(allExercises), block, sets);
      }
    }
    addBlock(addSession(null, "active"), "a", 0, [{ weight: 500, reps: 5 }]);

    const rows = candidates();
    const reference = referenceRecords();
    expect(summarizeRecordCandidates(rows)).toEqual(reference);
    expect(rows.length).toBeLessThan(countQualifyingSets());

    // One exercise's screen shows what the Records list does, in one query.
    for (const exerciseId of allExercises) {
      const before = statementCount();
      const records = await getExercisePersonalRecords(exerciseId);
      expect(statementCount() - before).toBe(1);
      const expected = reference.find((r) => r.exerciseId === exerciseId);
      if (expected) {
        const {
          exerciseName: _name,
          exerciseCategory: _category,
          ...rest
        } = expected;
        expect(records).toEqual(rest);
      } else {
        expect(records).toBeNull();
      }
    }
  },
);
