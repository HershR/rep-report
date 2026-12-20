import { runMigrations } from "@/db/migrate";
import { BackupFormatError } from "@/features/backup/errors";
import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  LEGACY_MIGRATION_TAG,
  parseLegacyBackup,
  writeLegacyBackup,
  type LegacyBackupData,
} from "@/features/backup/legacyBackup";

import {
  createTestDatabase,
  loadAppMigrations,
  type TestDatabase,
} from "../../helpers/sqlite";

const T = "2026-01-01T00:00:00.000Z";
const stamps = { createdAt: T, updatedAt: T };

function exercise(id: string, name: string, category: string | null) {
  return {
    id,
    wgerExerciseId: null,
    name,
    description: null,
    category,
    equipment: null,
    primaryMuscles: null,
    secondaryMuscles: null,
    imageUrl: null,
    isFavorite: 0,
    source: "custom" as const,
    ...stamps,
  };
}

function v1Data(): LegacyBackupData {
  return {
    exercises: [
      exercise("ex-row", "Barbell Row", "Back"),
      exercise("ex-bike", "Bike", "Cardio"),
    ],
    workoutTemplates: [
      { id: "t-1", name: "Pull", description: null, ...stamps },
    ],
    workoutTemplateExercises: [
      {
        id: "te-1",
        templateId: "t-1",
        exerciseId: "ex-row",
        orderIndex: 0,
        notes: null,
        ...stamps,
      },
    ],
    workoutTemplateSets: [
      {
        id: "ts-1",
        templateExerciseId: "te-1",
        orderIndex: 0,
        targetReps: 8,
        targetWeight: 60,
        targetDurationSeconds: null,
        targetDistance: null,
        setType: "normal",
        ...stamps,
      },
    ],
    workoutSessions: [
      {
        id: "s-1",
        templateId: "t-1",
        name: "Pull",
        startedAt: T,
        completedAt: T,
        durationSeconds: 3600,
        notes: null,
        status: "completed",
        ...stamps,
      },
    ],
    workoutSessionExercises: [
      {
        id: "se-1",
        workoutSessionId: "s-1",
        exerciseId: "ex-row",
        orderIndex: 0,
        notes: null,
        ...stamps,
      },
    ],
    workoutSets: [
      {
        id: "ws-1",
        workoutSessionExerciseId: "se-1",
        orderIndex: 0,
        reps: 8,
        weight: 60,
        durationSeconds: null,
        distance: null,
        isCompleted: 1,
        setType: "normal",
        ...stamps,
      },
    ],
    profile: [{ id: "p-1", displayName: "Sam", dateOfBirth: null, ...stamps }],
    measurements: [
      {
        id: "m-1",
        measurementType: "weight",
        value: 80,
        unit: "kg",
        measuredAt: T,
        notes: null,
        ...stamps,
      },
    ],
    appSettings: [],
  };
}

function envelope(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    migration: LEGACY_MIGRATION_TAG,
    data: v1Data(),
    ...overrides,
  });
}

describe("parseLegacyBackup", () => {
  test("accepts a v1 backup taken at 0003", () => {
    expect(parseLegacyBackup(envelope())).toEqual(v1Data());
  });

  test.each([
    ["not JSON", "{"],
    ["another format", envelope({ format: "something-else" })],
    ["another version", envelope({ version: 2 })],
    ["another migration", envelope({ migration: "0004_many_warbird" })],
    [
      "a damaged row",
      envelope({ data: { ...v1Data(), exercises: [{ id: "x" }] } }),
    ],
  ])("rejects %s", (_label, text) => {
    expect(() => parseLegacyBackup(text)).toThrow(BackupFormatError);
  });
});

describe("writeLegacyBackup", () => {
  let database: TestDatabase;

  beforeEach(() => {
    database = createTestDatabase();
  });

  afterEach(() => {
    database.close();
  });

  test("builds the backup at 0003, and the normal migrations bring it forward", () => {
    const migrations = loadAppMigrations();
    const { executor } = database;

    writeLegacyBackup(executor, parseLegacyBackup(envelope()), migrations);
    const tags = executor.all<{ n: number }>(
      `SELECT count(*) AS n FROM "__drizzle_migrations"`,
    );
    expect(tags[0].n).toBe(
      migrations.findIndex((m) => m.tag === LEGACY_MIGRATION_TAG) + 1,
    );

    runMigrations(executor, migrations);

    const exercises = executor.all<{ id: string; tracking_type: string }>(
      "SELECT id, tracking_type FROM exercises ORDER BY id",
    );
    expect(exercises).toEqual([
      { id: "ex-bike", tracking_type: "duration_distance" },
      { id: "ex-row", tracking_type: "weight_reps" },
    ]);
    const [set] = executor.all<{
      reps: number;
      weight: number;
      is_completed: number;
    }>("SELECT reps, weight, is_completed FROM workout_sets");
    expect(set).toEqual({ reps: 8, weight: 60, is_completed: 1 });
    expect(executor.all("PRAGMA foreign_key_check")).toEqual([]);
  });

  test("a broken reference rejects the backup and writes no rows", () => {
    const { executor } = database;
    const data = v1Data();
    data.workoutSessionExercises[0].exerciseId = "missing";

    expect(() =>
      writeLegacyBackup(executor, data, loadAppMigrations()),
    ).toThrow(BackupFormatError);
    expect(
      executor.all<{ n: number }>("SELECT count(*) AS n FROM exercises")[0].n,
    ).toBe(0);
  });
});
