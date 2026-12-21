import { runMigrations, type SqlExecutor } from "@/db/migrate";

import {
  createTestDatabase,
  loadAppMigrations,
  type TestDatabase,
} from "../helpers/sqlite";

const T = "2026-01-01T00:00:00.000Z";
const TAG = "0004_many_warbird";

let database: TestDatabase;
let executor: SqlExecutor;

beforeEach(() => {
  database = createTestDatabase();
  executor = database.executor;
});

afterEach(() => {
  database.close();
});

type SetValues = {
  reps?: number;
  weight?: number;
  duration?: number;
  distance?: number;
};

function addExercise(
  id: string,
  name: string,
  category: string | null,
  sets: SetValues[],
  source: "custom" | "wger" = "custom",
) {
  executor.run(
    `INSERT INTO exercises (id, name, category, source, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
    [id, name, category, source, T, T],
  );
  if (sets.length === 0) return;
  executor.run(
    `INSERT INTO workout_session_exercises (id, workout_session_id, exercise_id, created_at, updated_at) VALUES (?, 's-1', ?, ?, ?)`,
    [`wse-${id}`, id, T, T],
  );
  sets.forEach((set, index) => {
    executor.run(
      `INSERT INTO workout_sets (id, workout_session_exercise_id, order_index, reps, weight, duration_seconds, distance, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        `set-${id}-${index}`,
        `wse-${id}`,
        index,
        set.reps ?? null,
        set.weight ?? null,
        set.duration ?? null,
        set.distance ?? null,
        T,
        T,
      ],
    );
  });
}

function addTemplateTarget(exerciseId: string, target: SetValues) {
  executor.run(
    `INSERT OR IGNORE INTO workout_templates (id, name, created_at, updated_at) VALUES ('t-1', 'Plan', ?, ?)`,
    [T, T],
  );
  executor.run(
    `INSERT INTO workout_template_exercises (id, template_id, exercise_id, created_at, updated_at) VALUES (?, 't-1', ?, ?, ?)`,
    [`wte-${exerciseId}`, exerciseId, T, T],
  );
  executor.run(
    `INSERT INTO workout_template_sets (id, template_exercise_id, target_reps, target_weight, target_duration_seconds, target_distance, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      `wts-${exerciseId}`,
      `wte-${exerciseId}`,
      target.reps ?? null,
      target.weight ?? null,
      target.duration ?? null,
      target.distance ?? null,
      T,
      T,
    ],
  );
}

function trackingTypes(): Record<string, string> {
  return Object.fromEntries(
    executor
      .all<{
        id: string;
        tracking_type: string;
      }>("SELECT id, tracking_type FROM exercises")
      .map((row) => [row.id, row.tracking_type]),
  );
}

test("0004 backfills tracking_type from the category and logged sets (review H2)", () => {
  const migrations = loadAppMigrations();
  const index = migrations.findIndex((migration) => migration.tag === TAG);
  expect(index).toBeGreaterThan(0);

  runMigrations(executor, migrations.slice(0, index));
  executor.run(
    `INSERT INTO workout_sessions (id, name, started_at, status, created_at, updated_at) VALUES ('s-1', 'Workout', ?, 'completed', ?, ?)`,
    [T, T, T],
  );
  addExercise("row-machine", "Rowing machine", "Cardio", [], "wger");
  addExercise(
    "barbell-row",
    "Barbell Row",
    "Back",
    [{ reps: 8, weight: 60 }],
    "wger",
  );
  // The old name rule forced time/distance inputs on this one: its sets prove
  // nothing, and WGER's category decides.
  addExercise(
    "forced-row",
    "Bent Over Row",
    "Back",
    [{ duration: 60 }],
    "wger",
  );
  addExercise("crunches", "Crunches", "Abs", [], "wger");
  addExercise("treadmill", "Treadmill run", null, [
    { duration: 1200, distance: 3 },
  ]);
  addExercise("timed-plank", "Plank", "Abs", [{ duration: 60 }]);
  addExercise("mixed", "Sled push", null, [{ reps: 5 }, { distance: 0.1 }]);
  addExercise("planned-bike", "Bike intervals", null, []);
  addTemplateTarget("planned-bike", { duration: 900, reps: 0 });
  addExercise("planned-squat", "Squat", "Legs", []);
  addTemplateTarget("planned-squat", { reps: 5, weight: 100 });

  runMigrations(executor, migrations);

  expect(trackingTypes()).toEqual({
    "row-machine": "duration_distance",
    "barbell-row": "weight_reps",
    "forced-row": "weight_reps",
    crunches: "weight_reps",
    treadmill: "duration_distance",
    "timed-plank": "duration_distance",
    mixed: "weight_reps",
    "planned-bike": "duration_distance",
    "planned-squat": "weight_reps",
  });
});
