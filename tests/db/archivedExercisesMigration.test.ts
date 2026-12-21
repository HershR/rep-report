import { runMigrations, type SqlExecutor } from "@/db/migrate";

import {
  createTestDatabase,
  loadAppMigrations,
  type TestDatabase,
} from "../helpers/sqlite";

const T = "2026-01-01T00:00:00.000Z";
const TAG = "0007_archived_exercises";

let database: TestDatabase;
let executor: SqlExecutor;

beforeEach(() => {
  database = createTestDatabase();
  executor = database.executor;
  const migrations = loadAppMigrations();
  const index = migrations.findIndex((m) => m.tag === TAG);
  expect(index).toBeGreaterThan(0);
  runMigrations(executor, migrations.slice(0, index));
});

afterEach(() => {
  database.close();
});

test(`${TAG} adds archived_at, NULL for every existing exercise`, () => {
  executor.run(
    "INSERT INTO exercises (id, name, source, is_favorite, created_at, updated_at) VALUES ('c', 'Custom', 'custom', 1, ?, ?)",
    [T, T],
  );
  const migrations = loadAppMigrations();
  const index = migrations.findIndex((m) => m.tag === TAG);
  expect(runMigrations(executor, migrations.slice(0, index + 1))).toEqual([
    TAG,
  ]);
  expect(
    executor.all(
      "SELECT id, archived_at, is_favorite, updated_at FROM exercises",
    ),
  ).toEqual([{ id: "c", archived_at: null, is_favorite: 1, updated_at: T }]);
});
