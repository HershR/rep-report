import {
  getLastAppliedMigrationMillis,
  MigrationError,
  readMigrations,
  runMigrations,
  type SqlExecutor,
} from "@/db/migrate";

import {
  columnNames,
  countRows,
  createTestDatabase,
  foreignKeysEnabled,
  legacyDrizzleMigrate,
  loadAppMigrations,
  schemaSnapshot,
  syntheticMigration,
  tableNames,
  type TestDatabase,
} from "../helpers/sqlite";

const APP_TABLES = [
  "app_settings",
  "exercises",
  "measurements",
  "profile",
  "workout_session_exercises",
  "workout_sessions",
  "workout_sets",
  "workout_template_exercises",
  "workout_template_sets",
  "workout_templates",
];

const T = "2026-01-01T00:00:00.000Z";

/**
 * A small but realistic data set. `strandedActive` adds a second, older
 * `active` session - only possible before 0003's one-active index.
 */
function seedWorkoutData(
  executor: SqlExecutor,
  { strandedActive }: { strandedActive: boolean },
) {
  executor.run(
    `INSERT INTO exercises (id, name, source, created_at, updated_at) VALUES (?, ?, 'custom', ?, ?)`,
    ["ex-1", "Bench Press", T, T],
  );
  const sessions: [string, string, string][] = [
    ["s-done", "completed", "2026-01-01T10:00:00.000Z"],
    ...(strandedActive
      ? [
          ["s-old-active", "active", "2026-01-02T10:00:00.000Z"] as [
            string,
            string,
            string,
          ],
        ]
      : []),
    ["s-new-active", "active", "2026-01-03T10:00:00.000Z"],
  ];
  for (const [id, status, startedAt] of sessions) {
    executor.run(
      `INSERT INTO workout_sessions (id, name, started_at, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
      [id, `Workout ${id}`, startedAt, status, T, T],
    );
    executor.run(
      `INSERT INTO workout_session_exercises (id, workout_session_id, exercise_id, created_at, updated_at) VALUES (?, ?, 'ex-1', ?, ?)`,
      [`wse-${id}`, id, T, T],
    );
    for (const order of [0, 1]) {
      executor.run(
        `INSERT INTO workout_sets (id, workout_session_exercise_id, order_index, reps, weight, created_at, updated_at) VALUES (?, ?, ?, 5, 100, ?, ?)`,
        [`set-${id}-${order}`, `wse-${id}`, order, T, T],
      );
    }
  }
}

function ids(executor: SqlExecutor, table: string): string[] {
  return executor
    .all<{ id: string }>(`SELECT id FROM "${table}" ORDER BY id`)
    .map((row) => row.id);
}

let database: TestDatabase;
let executor: SqlExecutor;

beforeEach(() => {
  database = createTestDatabase();
  executor = database.executor;
});

afterEach(() => {
  database.close();
});

describe("readMigrations", () => {
  test("reads the shipped bundle in journal order", () => {
    const migrations = loadAppMigrations();
    expect(migrations.map((m) => m.tag)).toEqual([
      "0000_boring_paper_doll",
      "0001_silky_jack_power",
      "0002_sleepy_inhumans",
      "0003_cool_malcolm_colcord",
      "0004_many_warbird",
      "0005_sturdy_master_mold",
      "0006_canonical_exercise_names",
      "0007_archived_exercises",
    ]);
    // Strictly increasing `when`, or the "newer than last applied" filter skips some.
    const millis = migrations.map((m) => m.folderMillis);
    expect([...millis].sort((a, b) => a - b)).toEqual(millis);
    expect(new Set(millis).size).toBe(millis.length);
    for (const migration of migrations) {
      expect(migration.statements.length).toBeGreaterThan(0);
      for (const statement of migration.statements) {
        expect(statement).not.toContain("--> statement-breakpoint");
        expect(statement.trim()).not.toBe("");
      }
    }
  });

  test("throws MigrationError when a journal entry has no SQL", () => {
    expect(() =>
      readMigrations({
        journal: {
          entries: [
            { idx: 7, when: 1, tag: "0007_missing", breakpoints: true },
          ],
        },
        migrations: {},
      }),
    ).toThrow(MigrationError);
  });

  test("drops empty segments between breakpoints", () => {
    const [migration] = readMigrations({
      journal: {
        entries: [{ idx: 0, when: 1, tag: "0000_x", breakpoints: true }],
      },
      migrations: {
        m0000:
          "SELECT 1;--> statement-breakpoint\n--> statement-breakpoint\nSELECT 2;",
      },
    });
    expect(migration.statements.map((s) => s.trim())).toEqual([
      "SELECT 1;",
      "SELECT 2;",
    ]);
  });
});

describe("runMigrations", () => {
  test("applies every migration to a fresh database and leaves foreign keys on", () => {
    const migrations = loadAppMigrations();
    expect(getLastAppliedMigrationMillis(executor)).toBeNull();
    expect(foreignKeysEnabled(executor)).toBe(0);

    const applied = runMigrations(executor, migrations);

    expect(applied).toEqual(migrations.map((m) => m.tag));
    expect(tableNames(executor)).toEqual(
      ["__drizzle_migrations", ...APP_TABLES].sort(),
    );
    expect(columnNames(executor, "workout_template_sets")).toContain(
      "target_distance",
    );
    expect(columnNames(executor, "app_settings")).toEqual(
      expect.arrayContaining([
        "rest_timer_enabled",
        "rest_timer_default_seconds",
      ]),
    );
    expect(foreignKeysEnabled(executor)).toBe(1);
    expect(getLastAppliedMigrationMillis(executor)).toBe(
      migrations[migrations.length - 1].folderMillis,
    );
    // Bookkeeping in drizzle's format: one row per migration, hash '', created_at = `when`.
    expect(
      executor.all<{ hash: string; created_at: number }>(
        `SELECT hash, created_at FROM "__drizzle_migrations" ORDER BY created_at`,
      ),
    ).toEqual(
      migrations.map((m) => ({ hash: "", created_at: m.folderMillis })),
    );
  });

  test("the one-active-workout index exists after migrating", () => {
    runMigrations(executor, loadAppMigrations());
    executor.run(
      `INSERT INTO workout_sessions (id, name, started_at, status, created_at, updated_at) VALUES ('a', 'A', ?, 'active', ?, ?)`,
      [T, T, T],
    );
    expect(() =>
      executor.run(
        `INSERT INTO workout_sessions (id, name, started_at, status, created_at, updated_at) VALUES ('b', 'B', ?, 'active', ?, ?)`,
        [T, T, T],
      ),
    ).toThrow(/UNIQUE/);
  });

  test("re-running applies nothing and still leaves foreign keys on", () => {
    const migrations = loadAppMigrations();
    runMigrations(executor, migrations);
    executor.exec("PRAGMA foreign_keys = OFF");

    expect(runMigrations(executor, migrations)).toEqual([]);
    expect(countRows(executor, "__drizzle_migrations")).toBe(migrations.length);
    expect(foreignKeysEnabled(executor)).toBe(1);
  });

  test("a database at an intermediate migration keeps its data through the rest", () => {
    const migrations = loadAppMigrations();
    expect(runMigrations(executor, migrations.slice(0, 3))).toEqual(
      migrations.slice(0, 3).map((m) => m.tag),
    );
    seedWorkoutData(executor, { strandedActive: true });
    executor.run(
      `INSERT INTO app_settings (id, created_at, updated_at) VALUES ('default', ?, ?)`,
      [T, T],
    );
    executor.run(
      `INSERT INTO measurements (id, measurement_type, value, unit, measured_at, created_at, updated_at) VALUES ('m-lb', 'weight', 200, 'lb', ?, ?, ?), ('m-in', 'waist', 30, 'in', ?, ?, ?), ('m-kg', 'weight', 80, 'kg', ?, ?, ?)`,
      [T, T, T, T, T, T, T, T, T],
    );

    expect(runMigrations(executor, migrations)).toEqual(
      migrations.slice(3).map((m) => m.tag),
    );

    // 0003 keeps only the newest active session; the stranded one goes with its children.
    expect(ids(executor, "workout_sessions")).toEqual([
      "s-done",
      "s-new-active",
    ]);
    expect(ids(executor, "workout_session_exercises")).toEqual([
      "wse-s-done",
      "wse-s-new-active",
    ]);
    expect(ids(executor, "workout_sets")).toEqual([
      "set-s-done-0",
      "set-s-done-1",
      "set-s-new-active-0",
      "set-s-new-active-1",
    ]);
    expect(ids(executor, "exercises")).toEqual(["ex-1"]);
    // ... and stores measurements canonically (0005 then drops the unit column).
    const measurements = executor.all<{ id: string; value: number }>(
      "SELECT id, value FROM measurements ORDER BY id",
    );
    expect(measurements.map((m) => m.id)).toEqual(["m-in", "m-kg", "m-lb"]);
    expect(measurements[0].value).toBeCloseTo(76.2, 10);
    expect(measurements[1].value).toBe(80);
    expect(measurements[2].value).toBeCloseTo(90.718474, 10);
    // 0002's defaults reached the existing settings row, which 0005 re-keys.
    expect(
      executor.all(
        "SELECT id, rest_timer_enabled, rest_timer_default_seconds FROM app_settings",
      ),
    ).toEqual([
      {
        id: "singleton",
        rest_timer_enabled: 1,
        rest_timer_default_seconds: 90,
      },
    ]);
    expect(executor.all("PRAGMA foreign_key_check")).toEqual([]);
    expect(foreignKeysEnabled(executor)).toBe(1);
  });

  describe("table rebuilds (the bug this runner fixes)", () => {
    // Exactly how drizzle-kit writes a SQLite table rebuild (here: giving
    // `name` a default). The PRAGMAs are its own; they only work outside a
    // transaction.
    const REBUILD_WORKOUT_SESSIONS = `PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE \`__new_workout_sessions\` (
	\`id\` text PRIMARY KEY NOT NULL,
	\`template_id\` text,
	\`name\` text DEFAULT 'Workout' NOT NULL,
	\`started_at\` text NOT NULL,
	\`completed_at\` text,
	\`duration_seconds\` integer,
	\`notes\` text,
	\`status\` text DEFAULT 'active' NOT NULL,
	\`created_at\` text NOT NULL,
	\`updated_at\` text NOT NULL,
	FOREIGN KEY (\`template_id\`) REFERENCES \`workout_templates\`(\`id\`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
INSERT INTO \`__new_workout_sessions\`("id", "template_id", "name", "started_at", "completed_at", "duration_seconds", "notes", "status", "created_at", "updated_at") SELECT "id", "template_id", "name", "started_at", "completed_at", "duration_seconds", "notes", "status", "created_at", "updated_at" FROM \`workout_sessions\`;--> statement-breakpoint
DROP TABLE \`workout_sessions\`;--> statement-breakpoint
ALTER TABLE \`__new_workout_sessions\` RENAME TO \`workout_sessions\`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX \`workout_sessions_started_at_idx\` ON \`workout_sessions\` (\`started_at\`);--> statement-breakpoint
CREATE INDEX \`workout_sessions_completed_at_idx\` ON \`workout_sessions\` (\`completed_at\`);--> statement-breakpoint
CREATE UNIQUE INDEX \`workout_sessions_one_active_uidx\` ON \`workout_sessions\` (\`status\`) WHERE "workout_sessions"."status" = 'active';`;

    function migratedWithData(): { before: Record<string, string[]> } {
      runMigrations(executor, loadAppMigrations());
      seedWorkoutData(executor, { strandedActive: false });
      return {
        before: {
          workout_sessions: ids(executor, "workout_sessions"),
          workout_session_exercises: ids(executor, "workout_session_exercises"),
          workout_sets: ids(executor, "workout_sets"),
        },
      };
    }

    test("child exercises and sets survive a drizzle-kit rebuild of workout_sessions", () => {
      const { before } = migratedWithData();
      expect(before.workout_sets).toHaveLength(4);
      const rebuild = syntheticMigration(
        "0004_rebuild_sessions",
        REBUILD_WORKOUT_SESSIONS,
      );

      expect(
        runMigrations(executor, [...loadAppMigrations(), rebuild]),
      ).toEqual(["0004_rebuild_sessions"]);

      expect(ids(executor, "workout_sessions")).toEqual(
        before.workout_sessions,
      );
      expect(ids(executor, "workout_session_exercises")).toEqual(
        before.workout_session_exercises,
      );
      expect(ids(executor, "workout_sets")).toEqual(before.workout_sets);
      expect(
        executor.all<{ dflt_value: string | null }>(
          "SELECT dflt_value FROM pragma_table_info('workout_sessions') WHERE name = 'name'",
        ),
      ).toEqual([{ dflt_value: "'Workout'" }]);
      expect(executor.all("PRAGMA foreign_key_check")).toEqual([]);
      expect(foreignKeysEnabled(executor)).toBe(1);
      // Cascades still work against the rebuilt parent.
      executor.exec("DELETE FROM workout_sessions WHERE id = 's-done'");
      expect(ids(executor, "workout_sets")).toEqual([
        "set-s-new-active-0",
        "set-s-new-active-1",
      ]);
    });

    test("drizzle's old runner (BEGIN with foreign keys on) cascades the rebuild into the children", () => {
      // Documents why migrate.ts exists: inside a transaction `PRAGMA
      // foreign_keys=OFF` is ignored, so `DROP TABLE` deletes every child row.
      const { before } = migratedWithData();
      expect(before.workout_sets).toHaveLength(4);
      executor.exec("PRAGMA foreign_keys = ON");
      const rebuild = syntheticMigration(
        "0004_rebuild_sessions",
        REBUILD_WORKOUT_SESSIONS,
      );

      legacyDrizzleMigrate(executor, [...loadAppMigrations(), rebuild]);

      expect(ids(executor, "workout_sessions")).toEqual(
        before.workout_sessions,
      );
      expect(countRows(executor, "workout_session_exercises")).toBe(0);
      expect(countRows(executor, "workout_sets")).toBe(0);
    });
  });

  test("a migration that leaves dangling references throws, rolls back and leaves foreign keys on", () => {
    const migrations = loadAppMigrations();
    runMigrations(executor, migrations);
    seedWorkoutData(executor, { strandedActive: false });
    executor.exec("PRAGMA foreign_keys = OFF");
    const schemaBefore = schemaSnapshot(executor);
    const setsBefore = ids(executor, "workout_sets");
    // A valid schema change followed by a delete that orphans session exercises.
    const broken = syntheticMigration(
      "0004_orphans",
      `ALTER TABLE \`workout_sessions\` ADD \`rpe\` integer;--> statement-breakpoint
DELETE FROM \`workout_sessions\` WHERE \`status\` = 'completed';`,
    );

    expect(() => runMigrations(executor, [...migrations, broken])).toThrow(
      MigrationError,
    );
    expect(() => runMigrations(executor, [...migrations, broken])).toThrow(
      /broken references \(workout_session_exercises → workout_sessions\)/,
    );

    expect(schemaSnapshot(executor)).toEqual(schemaBefore);
    expect(ids(executor, "workout_sessions")).toEqual([
      "s-done",
      "s-new-active",
    ]);
    expect(ids(executor, "workout_sets")).toEqual(setsBefore);
    expect(countRows(executor, "__drizzle_migrations")).toBe(migrations.length);
    expect(getLastAppliedMigrationMillis(executor)).toBe(
      migrations[migrations.length - 1].folderMillis,
    );
    expect(foreignKeysEnabled(executor)).toBe(1);
  });

  test("dangling rows that predate the migration don't block it", () => {
    // Only violations a migration introduces fail it: one stray orphan must not
    // stop every later migration, and with it app start-up.
    const migrations = loadAppMigrations();
    runMigrations(executor, migrations.slice(0, 3));
    executor.exec("PRAGMA foreign_keys = OFF");
    executor.run(
      `INSERT INTO workout_sets (id, workout_session_exercise_id, created_at, updated_at) VALUES ('orphan', 'gone', ?, ?)`,
      [T, T],
    );

    expect(runMigrations(executor, migrations)).toEqual(
      migrations.slice(3).map((m) => m.tag),
    );
    expect(getLastAppliedMigrationMillis(executor)).toBe(
      migrations[migrations.length - 1].folderMillis,
    );
    expect(foreignKeysEnabled(executor)).toBe(1);
  });

  test("a migration with a SQL error rolls back every pending migration", () => {
    const migrations = loadAppMigrations();
    const broken = syntheticMigration(
      "0004_broken",
      "ALTER TABLE `no_such_table` ADD `x` integer;",
    );

    expect(() => runMigrations(executor, [...migrations, broken])).toThrow(
      /no_such_table/,
    );

    expect(tableNames(executor)).toEqual(["__drizzle_migrations"]);
    expect(countRows(executor, "__drizzle_migrations")).toBe(0);
    expect(foreignKeysEnabled(executor)).toBe(1);
    // A later, fixed run still applies everything.
    expect(runMigrations(executor, migrations)).toHaveLength(migrations.length);
  });

  describe("compatibility with databases migrated by drizzle's migrate()", () => {
    test("a fully migrated drizzle database is recognised and not re-migrated", () => {
      const migrations = loadAppMigrations();
      legacyDrizzleMigrate(executor, migrations);
      seedWorkoutData(executor, { strandedActive: false });
      const schemaBefore = schemaSnapshot(executor);

      expect(runMigrations(executor, migrations)).toEqual([]);
      expect(schemaSnapshot(executor)).toEqual(schemaBefore);
      expect(countRows(executor, "__drizzle_migrations")).toBe(
        migrations.length,
      );
      expect(foreignKeysEnabled(executor)).toBe(1);
    });

    test("a partially migrated drizzle database gets only the newer migrations", () => {
      const migrations = loadAppMigrations();
      legacyDrizzleMigrate(executor, migrations.slice(0, 2));

      expect(runMigrations(executor, migrations)).toEqual(
        migrations.slice(2).map((m) => m.tag),
      );
      expect(
        executor
          .all<{
            created_at: number;
          }>(
            `SELECT created_at FROM "__drizzle_migrations" ORDER BY created_at`,
          )
          .map((row) => row.created_at),
      ).toEqual(migrations.map((m) => m.folderMillis));
    });
  });
});
