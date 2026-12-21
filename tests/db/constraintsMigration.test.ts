import { runMigrations, type SqlExecutor } from "@/db/migrate";

import {
  columnNames,
  countRows,
  createTestDatabase,
  foreignKeysEnabled,
  loadAppMigrations,
  type TestDatabase,
} from "../helpers/sqlite";

const T = "2026-01-01T00:00:00.000Z";
const LATER = "2026-02-01T00:00:00.000Z";
const TAG = "0005_sturdy_master_mold";

let database: TestDatabase;
let executor: SqlExecutor;

beforeEach(() => {
  database = createTestDatabase();
  executor = database.executor;
  const migrations = loadAppMigrations();
  const index = migrations.findIndex((m) => m.tag === TAG);
  runMigrations(executor, migrations.slice(0, index));
});

afterEach(() => {
  database.close();
});

/** Applies 0005 alone; later migrations have their own tests. */
function migrate() {
  const migrations = loadAppMigrations();
  const index = migrations.findIndex((m) => m.tag === TAG);
  expect(runMigrations(executor, migrations.slice(0, index + 1))).toEqual([
    TAG,
  ]);
}

function rows<T>(sql: string): T[] {
  return executor.all<T>(sql);
}

describe(`${TAG} — normalizing rows written before the constraints`, () => {
  test("exercises: source follows the WGER id; bad lists and tracking types are reset", () => {
    executor.run(
      `INSERT INTO exercises (id, wger_exercise_id, name, equipment, primary_muscles, secondary_muscles, is_favorite, source, tracking_type, created_at, updated_at) VALUES
        ('wger-ok', 10, 'Bench', '["Barbell"]', '["Chest"]', NULL, 1, 'wger', 'weight_reps', ?, ?),
        ('wger-no-id', NULL, 'Orphan', 'not json', '{"a":1}', '[]', 0, 'wger', 'cardio', ?, ?),
        ('custom-with-id', 11, 'Mixed', NULL, NULL, NULL, 2, 'custom', 'duration_distance', ?, ?)`,
      [T, T, T, T, T, T],
    );

    migrate();

    expect(
      rows(
        "SELECT id, source, tracking_type, is_favorite, equipment, primary_muscles, secondary_muscles FROM exercises ORDER BY id",
      ),
    ).toEqual([
      {
        id: "custom-with-id",
        source: "wger",
        tracking_type: "duration_distance",
        is_favorite: 1,
        equipment: null,
        primary_muscles: null,
        secondary_muscles: null,
      },
      {
        id: "wger-no-id",
        source: "custom",
        tracking_type: "weight_reps",
        is_favorite: 0,
        equipment: null,
        primary_muscles: null,
        secondary_muscles: "[]",
      },
      {
        id: "wger-ok",
        source: "wger",
        tracking_type: "weight_reps",
        is_favorite: 1,
        equipment: '["Barbell"]',
        primary_muscles: '["Chest"]',
        secondary_muscles: null,
      },
    ]);
  });

  test("sessions and sets keep their history, with unknown enums mapped", () => {
    executor.run(
      `INSERT INTO exercises (id, name, source, created_at, updated_at) VALUES ('ex', 'Squat', 'custom', ?, ?)`,
      [T, T],
    );
    executor.run(
      `INSERT INTO workout_templates (id, name, created_at, updated_at) VALUES ('t', 'Legs', ?, ?)`,
      [T, T],
    );
    executor.run(
      `INSERT INTO workout_sessions (id, template_id, name, started_at, completed_at, status, created_at, updated_at) VALUES
        ('s-done', 't', 'A', ?, ?, 'completed', ?, ?),
        ('s-odd-ended', NULL, 'B', ?, ?, 'finished', ?, ?),
        ('s-odd-open', NULL, 'C', ?, NULL, 'paused', ?, ?),
        ('s-active', NULL, 'D', ?, NULL, 'active', ?, ?)`,
      [T, LATER, T, T, T, LATER, T, T, T, T, T, T, T, T],
    );
    executor.run(
      `INSERT INTO workout_session_exercises (id, workout_session_id, exercise_id, created_at, updated_at) VALUES ('wse', 's-done', 'ex', ?, ?)`,
      [T, T],
    );
    executor.run(
      `INSERT INTO workout_sets (id, workout_session_exercise_id, reps, weight, is_completed, set_type, created_at, updated_at) VALUES
        ('set-a', 'wse', 5, 100, 1, 'warmup', ?, ?),
        ('set-b', 'wse', 5, 100, 7, 'superset', ?, ?),
        ('set-c', 'wse', NULL, NULL, 0, 'normal', ?, ?)`,
      [T, T, T, T, T, T],
    );
    executor.run(
      `INSERT INTO workout_template_exercises (id, template_id, exercise_id, created_at, updated_at) VALUES ('wte', 't', 'ex', ?, ?)`,
      [T, T],
    );
    executor.run(
      `INSERT INTO workout_template_sets (id, template_exercise_id, target_reps, set_type, created_at, updated_at) VALUES ('wts', 'wte', 5, 'amrap', ?, ?)`,
      [T, T],
    );

    migrate();

    expect(
      rows("SELECT id, status, template_id FROM workout_sessions ORDER BY id"),
    ).toEqual([
      { id: "s-active", status: "active", template_id: null },
      { id: "s-done", status: "completed", template_id: "t" },
      { id: "s-odd-ended", status: "completed", template_id: null },
      { id: "s-odd-open", status: "cancelled", template_id: null },
    ]);
    expect(
      rows("SELECT id, is_completed, set_type FROM workout_sets ORDER BY id"),
    ).toEqual([
      { id: "set-a", is_completed: 1, set_type: "warmup" },
      { id: "set-b", is_completed: 1, set_type: "normal" },
      { id: "set-c", is_completed: 0, set_type: "normal" },
    ]);
    expect(rows("SELECT set_type FROM workout_template_sets")).toEqual([
      { set_type: "normal" },
    ]);
    // The rebuilds didn't cascade into children.
    expect(countRows(executor, "workout_session_exercises")).toBe(1);
    expect(countRows(executor, "workout_template_exercises")).toBe(1);
    expect(rows("PRAGMA foreign_key_check")).toEqual([]);
    expect(foreignKeysEnabled(executor)).toBe(1);
  });

  test("profile and settings keep their oldest row under the singleton id", () => {
    executor.run(
      `INSERT INTO profile (id, display_name, created_at, updated_at) VALUES ('p-new', 'Newer', ?, ?), ('p-old', 'Older', ?, ?)`,
      [LATER, LATER, T, T],
    );
    executor.run(
      `INSERT INTO app_settings (id, weight_unit, distance_unit, height_unit, theme_mode, rest_timer_enabled, created_at, updated_at) VALUES
        ('a-new', 'lb', 'mi', 'in', 'dark', 1, ?, ?),
        ('a-old', 'stone', 'km', 'cm', 'light', 0, ?, ?)`,
      [LATER, LATER, T, T],
    );

    migrate();

    expect(rows("SELECT id, display_name FROM profile")).toEqual([
      { id: "singleton", display_name: "Older" },
    ]);
    expect(
      rows(
        "SELECT id, weight_unit, distance_unit, height_unit, rest_timer_enabled FROM app_settings",
      ),
    ).toEqual([
      {
        id: "singleton",
        weight_unit: "lb",
        distance_unit: "km",
        height_unit: "cm",
        rest_timer_enabled: 0,
      },
    ]);
    expect(columnNames(executor, "app_settings")).not.toContain("theme_mode");
  });

  test("measurements: unknown types are dropped, stray display units converted", () => {
    executor.run(
      `INSERT INTO measurements (id, measurement_type, value, unit, measured_at, created_at, updated_at) VALUES
        ('m-kg', 'weight', 80, 'kg', ?, ?, ?),
        ('m-lb', 'weight', 200, 'lb', ?, ?, ?),
        ('m-in', 'waist', 30, 'in', ?, ?, ?),
        ('m-odd', 'neck', 40, 'cm', ?, ?, ?)`,
      [T, T, T, T, T, T, T, T, T, T, T, T],
    );

    migrate();

    const measurements = rows<{ id: string; value: number }>(
      "SELECT id, value FROM measurements ORDER BY id",
    );
    expect(measurements.map((m) => m.id)).toEqual(["m-in", "m-kg", "m-lb"]);
    expect(measurements[0].value).toBeCloseTo(76.2, 10);
    expect(measurements[1].value).toBe(80);
    expect(measurements[2].value).toBeCloseTo(90.718474, 10);
    expect(columnNames(executor, "measurements")).not.toContain("unit");
  });
});

describe(`${TAG} — constraints and indexes`, () => {
  beforeEach(() => {
    migrate();
  });

  test.each([
    [
      "an unknown exercise source",
      `INSERT INTO exercises (id, name, source, created_at, updated_at) VALUES ('x', 'X', 'other', '${T}', '${T}')`,
    ],
    [
      "a WGER exercise without a WGER id",
      `INSERT INTO exercises (id, name, source, created_at, updated_at) VALUES ('x', 'X', 'wger', '${T}', '${T}')`,
    ],
    [
      "a custom exercise with a WGER id",
      `INSERT INTO exercises (id, wger_exercise_id, name, source, created_at, updated_at) VALUES ('x', 5, 'X', 'custom', '${T}', '${T}')`,
    ],
    [
      "a non-boolean favorite flag",
      `INSERT INTO exercises (id, name, source, is_favorite, created_at, updated_at) VALUES ('x', 'X', 'custom', 2, '${T}', '${T}')`,
    ],
    [
      "an unknown session status",
      `INSERT INTO workout_sessions (id, name, started_at, status, created_at, updated_at) VALUES ('s', 'S', '${T}', 'paused', '${T}', '${T}')`,
    ],
    [
      "a second profile row",
      `INSERT INTO profile (id, display_name, created_at, updated_at) VALUES ('other', 'X', '${T}', '${T}')`,
    ],
    [
      "a settings row with another id",
      `INSERT INTO app_settings (id, created_at, updated_at) VALUES ('other', '${T}', '${T}')`,
    ],
    [
      "an unknown weight unit",
      `INSERT INTO app_settings (weight_unit, created_at, updated_at) VALUES ('stone', '${T}', '${T}')`,
    ],
    [
      "an unknown measurement type",
      `INSERT INTO measurements (id, measurement_type, value, measured_at, created_at, updated_at) VALUES ('m', 'neck', 1, '${T}', '${T}', '${T}')`,
    ],
  ])("rejects %s", (_label, sql) => {
    expect(() => executor.exec(sql)).toThrow(/CHECK constraint failed/);
  });

  test("the single-row tables default to the singleton id", () => {
    executor.exec(
      `INSERT INTO app_settings (created_at, updated_at) VALUES ('${T}', '${T}')`,
    );
    executor.exec(
      `INSERT INTO app_settings (created_at, updated_at) VALUES ('${T}', '${T}') ON CONFLICT DO NOTHING`,
    );
    expect(rows("SELECT id FROM app_settings")).toEqual([{ id: "singleton" }]);
  });

  test("per-exercise history and name ordering use indexes", () => {
    const plan = (sql: string) =>
      rows<{ detail: string }>(`EXPLAIN QUERY PLAN ${sql}`)
        .map((row) => row.detail)
        .join(" | ");

    expect(
      plan("SELECT id FROM workout_session_exercises WHERE exercise_id = 'x'"),
    ).toMatch(/USING INDEX wse_exercise_id_idx/);
    expect(
      plan("SELECT id FROM workout_template_exercises WHERE exercise_id = 'x'"),
    ).toMatch(/USING INDEX wte_exercise_id_idx/);
    expect(
      plan("SELECT id FROM exercises ORDER BY name COLLATE NOCASE"),
    ).toMatch(/exercises_name_idx/);
    expect(
      plan(
        "SELECT id FROM measurements WHERE measurement_type = 'weight' ORDER BY measured_at DESC",
      ),
    ).not.toMatch(/TEMP B-TREE/);
  });
});
