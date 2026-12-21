import { readFileSync } from "node:fs";
import { join } from "node:path";

import { openDatabaseSync } from "expo-sqlite";
import Storage from "expo-sqlite/kv-store";

import * as client from "@/db/client";
import {
  readV1Tables,
  importV1DatabaseOnce,
  importV1DatabaseOnStartup,
  writeV1Import,
} from "@/features/backup/repositories/v1ImportRepository";
import { parseV1Tables } from "@/features/backup/v1Import";

import type { TestDrizzle } from "../../helpers/expoDrizzle";

jest.mock("@/db/client", () =>
  jest
    .requireActual<
      typeof import("../../helpers/expoDrizzle")
    >("../../helpers/expoDrizzle")
    .createTestDrizzle(),
);

let mockV1FileExists = true;
jest.mock("expo-file-system", () => ({
  File: jest.fn().mockImplementation(() => ({
    get exists() {
      return mockV1FileExists;
    },
  })),
}));
jest.mock("expo-sqlite", () => ({
  defaultDatabaseDirectory: "/data/files/SQLite",
  openDatabaseSync: jest.fn(),
}));
jest.mock("expo-sqlite/kv-store", () => {
  const store = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      getItemSync: (key: string) => store.get(key) ?? null,
      setItemSync: (key: string, value: string) => store.set(key, value),
      clear: () => store.clear(),
    },
  };
});

const { executor } = client as unknown as TestDrizzle;
const mockOpen = openDatabaseSync as jest.Mock;
const storage = Storage as unknown as { clear: () => void };

const { DatabaseSync } = process.getBuiltinModule("node:sqlite");
const V1_SCHEMA = readFileSync(
  join(__dirname, "../../fixtures/v1Schema.sql"),
  "utf8",
);

/** A v1 database file, built from v1's real schema, with a little history. */
function createV1Database() {
  const v1 = new DatabaseSync(":memory:");
  v1.exec(V1_SCHEMA);
  v1.exec(`
    INSERT INTO exercises (id, name, category, image, is_favorite) VALUES
      (73, 'Bench Press', 'Chest', 'https://wger.de/bench.png', 1),
      (9, 'Run', 'Cardio', NULL, 0);
    INSERT INTO routines (id, name, description, date_created, last_updated) VALUES
      (1, 'Push day', NULL, '2025-05-01T12:00:00.000Z', '2025-05-01T12:00:00.000Z');
    INSERT INTO routine_exercises (routine_id, exercise_id, "order") VALUES (1, 73, 0);
    INSERT INTO routine_schedule (routine_id, day) VALUES (1, 1);
    INSERT INTO workouts (id, date_created, last_updated, date, mode, notes, routine_id, exercise_id) VALUES
      (1, '2025-06-02T14:00:00.000Z', '2025-06-02T14:00:00.000Z', '2025-06-02', 0, NULL, 1, 73),
      (2, '2025-06-04T14:00:00.000Z', '2025-06-04T14:00:00.000Z', '2025-06-04', 1, 'easy', NULL, 9);
    INSERT INTO workout_sets (workout_id, "order", reps, weight, duration) VALUES
      (1, 0, 10, 135, NULL),
      (1, 1, 8, 145, NULL),
      (2, 0, NULL, NULL, '00:25:00');
    INSERT INTO weight_history (weight, date_created) VALUES (180, '2025-06-01T12:00:00.000Z');
    INSERT INTO user_settings (key, value) VALUES ('height', '178'), ('dob', '1998-05-04T04:00:00.000Z');
  `);
  return {
    getAllSync: <T>(sql: string) => v1.prepare(sql).all() as T[],
    closeSync: jest.fn(),
  };
}

function count(table: string): number {
  return executor.all<{ n: number }>(`SELECT count(*) AS n FROM ${table}`)[0].n;
}

beforeEach(() => {
  executor.exec(`
    DELETE FROM workout_sessions; DELETE FROM workout_templates;
    DELETE FROM exercises; DELETE FROM measurements; DELETE FROM profile;
  `);
  storage.clear();
  mockV1FileExists = true;
  mockOpen.mockReset();
});

test("writes v1's history, routines and body weight into v2", () => {
  const summary = writeV1Import(
    parseV1Tables(readV1Tables(createV1Database())),
  );

  expect(summary).toEqual({ workouts: 2, templates: 1, weighIns: 1 });
  expect(count("exercises")).toBe(2);
  expect(count("workout_sessions")).toBe(2);
  expect(count("workout_session_exercises")).toBe(2);
  expect(count("workout_sets")).toBe(3);
  expect(count("workout_templates")).toBe(1);
  expect(count("workout_template_sets")).toBe(2);
  expect(count("measurements")).toBe(2);

  expect(
    executor.all(
      `SELECT s.name, s.status, e.name AS exercise, w.reps, round(w.weight, 3) AS kg,
              w.duration_seconds AS secs, w.is_completed AS done
         FROM workout_sets w
         JOIN workout_session_exercises x ON x.id = w.workout_session_exercise_id
         JOIN workout_sessions s ON s.id = x.workout_session_id
         JOIN exercises e ON e.id = x.exercise_id
        ORDER BY s.started_at, w.order_index`,
    ),
  ).toEqual([
    {
      name: "Push day",
      status: "completed",
      exercise: "Bench Press",
      reps: 10,
      kg: 61.235,
      secs: null,
      done: 1,
    },
    {
      name: "Push day",
      status: "completed",
      exercise: "Bench Press",
      reps: 8,
      kg: 65.771,
      secs: null,
      done: 1,
    },
    {
      name: "Workout",
      status: "completed",
      exercise: "Run",
      reps: null,
      kg: null,
      secs: 1500,
      done: 1,
    },
  ]);
  expect(
    executor.all(
      "SELECT wger_exercise_id AS wger, is_favorite AS fav, tracking_type AS tracking FROM exercises ORDER BY wger_exercise_id",
    ),
  ).toEqual([
    { wger: 9, fav: 0, tracking: "duration_distance" },
    { wger: 73, fav: 1, tracking: "weight_reps" },
  ]);
});

test("attaches history to exercises the user already has and fills a blank birth date", () => {
  executor.exec(`
    INSERT INTO exercises (id, wger_exercise_id, name, source, tracking_type, is_favorite, created_at, updated_at)
      VALUES ('local-bench', 73, 'Bench Press', 'wger', 'weight_reps', 0, 'T', 'T');
    INSERT INTO profile (id, display_name, date_of_birth, created_at, updated_at)
      VALUES ('singleton', 'Sam', NULL, 'T', 'T');
  `);

  writeV1Import(parseV1Tables(readV1Tables(createV1Database())));

  expect(count("exercises")).toBe(2);
  expect(
    executor.all(
      "SELECT is_favorite AS fav FROM exercises WHERE id = 'local-bench'",
    ),
  ).toEqual([{ fav: 1 }]);
  expect(
    executor.all(
      "SELECT count(*) AS n FROM workout_session_exercises WHERE exercise_id = 'local-bench'",
    ),
  ).toEqual([{ n: 1 }]);
  expect(
    executor.all(
      "SELECT date_of_birth AS dob, display_name AS name FROM profile",
    ),
  ).toEqual([{ dob: "1998-05-04", name: "Sam" }]);
});

test("an empty v1 file writes nothing", () => {
  const v1 = new DatabaseSync(":memory:");
  v1.exec(V1_SCHEMA);
  const empty = {
    getAllSync: <T>(sql: string) => v1.prepare(sql).all() as T[],
  };

  expect(writeV1Import(parseV1Tables(readV1Tables(empty)))).toBeNull();
  expect(count("workout_sessions")).toBe(0);
});

describe("importV1DatabaseOnce", () => {
  test("does nothing without a v1 file", () => {
    mockV1FileExists = false;

    expect(importV1DatabaseOnce()).toBeNull();
    expect(mockOpen).not.toHaveBeenCalled();
  });

  test("imports once, closes the v1 file and never imports again", () => {
    const v1 = createV1Database();
    mockOpen.mockReturnValue(v1);

    expect(importV1DatabaseOnce()).toEqual({
      workouts: 2,
      templates: 1,
      weighIns: 1,
    });
    expect(mockOpen).toHaveBeenCalledWith("workouts", {
      useNewConnection: true,
    });
    expect(v1.closeSync).toHaveBeenCalled();

    expect(importV1DatabaseOnce()).toBeNull();
    expect(mockOpen).toHaveBeenCalledTimes(1);
    expect(count("workout_sessions")).toBe(2);
  });

  test("a failure on startup is logged, not thrown, and retried next launch", () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    mockOpen.mockImplementationOnce(() => {
      throw new Error("file is not a database");
    });

    expect(importV1DatabaseOnStartup()).toBeNull();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();

    mockOpen.mockReturnValue(createV1Database());
    expect(importV1DatabaseOnStartup()).toEqual(
      expect.objectContaining({ workouts: 2 }),
    );
  });
});
