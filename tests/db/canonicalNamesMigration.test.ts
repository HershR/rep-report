import { runMigrations, type SqlExecutor } from "@/db/migrate";
import {
  canonicalEquipmentName,
  muscleDisplayName,
  wgerEquipment,
  wgerMuscles,
} from "@/services/wger/constants";

import {
  createTestDatabase,
  loadAppMigrations,
  type TestDatabase,
} from "../helpers/sqlite";

const T = "2026-01-01T00:00:00.000Z";
const TAG = "0006_canonical_exercise_names";

/** WGER's live equipment names (`/api/v2/equipment/`), as the old mapper stored them. */
const WGER_EQUIPMENT_NAMES: Record<number, string> = {
  1: "Barbell",
  2: "SZ-Bar",
  3: "Dumbbell",
  4: "Gym mat",
  5: "Swiss Ball",
  6: "Pull-up bar",
  7: "none (bodyweight exercise)",
  8: "Bench",
  9: "Incline bench",
  10: "Kettlebell",
  11: "Resistance band",
  12: "Cable machine",
};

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

type Lists = {
  equipment?: string[] | null;
  primary?: string[] | null;
  secondary?: string[] | null;
};

function json(list: string[] | null | undefined): string | null {
  return list ? JSON.stringify(list) : null;
}

function addExercise(id: string, lists: Lists, wgerId: number | null = null) {
  executor.run(
    `INSERT INTO exercises (id, wger_exercise_id, name, equipment, primary_muscles, secondary_muscles, source, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      wgerId,
      id,
      json(lists.equipment),
      json(lists.primary),
      json(lists.secondary),
      wgerId === null ? "custom" : "wger",
      T,
      T,
    ],
  );
}

/** Applies 0006 alone; later migrations have their own tests. */
function migrate() {
  const migrations = loadAppMigrations();
  const index = migrations.findIndex((m) => m.tag === TAG);
  expect(runMigrations(executor, migrations.slice(0, index + 1))).toEqual([
    TAG,
  ]);
}

type Row = {
  equipment: string | null;
  primary_muscles: string | null;
  secondary_muscles: string | null;
  updated_at: string;
};

function lists(id: string): Lists & { updatedAt: string } {
  const [row] = executor.all<Row>(
    "SELECT equipment, primary_muscles, secondary_muscles, updated_at FROM exercises WHERE id = ?",
    [id],
  );
  const parse = (value: string | null) =>
    value === null ? null : (JSON.parse(value) as string[]);
  return {
    equipment: parse(row.equipment),
    primary: parse(row.primary_muscles),
    secondary: parse(row.secondary_muscles),
    updatedAt: row.updated_at,
  };
}

describe(`${TAG} — one vocabulary for muscle and equipment names`, () => {
  test("rewrites Latin muscle names to the canonical names, keeping order", () => {
    addExercise(
      "bench",
      {
        primary: ["Pectoralis major"],
        secondary: ["Anterior deltoid", "Triceps brachii"],
      },
      73,
    );
    addExercise(
      "squat",
      {
        primary: ["Quadriceps femoris", "Gluteus maximus"],
        secondary: ["Biceps femoris", "Gastrocnemius", "Soleus"],
      },
      615,
    );

    migrate();

    expect(lists("bench")).toMatchObject({
      primary: ["Chest"],
      secondary: ["Shoulders", "Triceps"],
    });
    expect(lists("squat")).toMatchObject({
      primary: ["Quads", "Glutes"],
      // Soleus has no English name: its Latin name is the canonical one.
      secondary: ["Hamstrings", "Calves", "Soleus"],
    });
  });

  test("leaves unknown names, canonical names, NULLs and empty lists untouched", () => {
    addExercise("custom", {
      equipment: ["Dumbbell"],
      primary: ["Forearms", "Biceps"],
      secondary: null,
    });
    addExercise("mixed", {
      primary: ["Neck", "Biceps brachii", "Brachialis"],
      secondary: [],
      equipment: null,
    });
    addExercise("bare", {});

    migrate();

    expect(lists("custom")).toEqual({
      equipment: ["Dumbbell"],
      primary: ["Forearms", "Biceps"],
      secondary: null,
      updatedAt: T,
    });
    expect(lists("mixed")).toEqual({
      equipment: null,
      primary: ["Neck", "Biceps", "Brachialis"],
      secondary: [],
      updatedAt: T,
    });
    expect(lists("bare")).toEqual({
      equipment: null,
      primary: null,
      secondary: null,
      updatedAt: T,
    });
  });

  test("a name that becomes a duplicate keeps its first position", () => {
    addExercise("dupe", {
      primary: ["Shoulders", "Lats", "Anterior deltoid", "Biceps brachii"],
    });

    migrate();

    expect(lists("dupe").primary).toEqual(["Shoulders", "Lats", "Biceps"]);
  });

  test("rewrites WGER equipment spellings to the filter names", () => {
    addExercise(
      "incline",
      { equipment: ["Incline bench", "Barbell", "Cable machine"] },
      538,
    );
    addExercise(
      "pushup",
      { equipment: ["none (bodyweight exercise)", "Gym mat"] },
      1,
    );

    migrate();

    expect(lists("incline").equipment).toEqual([
      "Incline Bench",
      "Barbell",
      "Cable machine",
    ]);
    expect(lists("pushup").equipment).toEqual(["Bodyweight", "Gym Mat"]);
  });

  test("lists that aren't JSON arrays don't stop the app from starting", () => {
    executor.run(
      `INSERT INTO exercises (id, name, equipment, primary_muscles, secondary_muscles, source, created_at, updated_at) VALUES ('odd', 'Odd', '{"a":1}', '"Pectoralis major"', 'not json', 'custom', ?, ?)`,
      [T, T],
    );

    migrate();

    expect(
      executor.all(
        "SELECT equipment, primary_muscles, secondary_muscles FROM exercises WHERE id = 'odd'",
      ),
    ).toEqual([
      {
        equipment: '{"a":1}',
        primary_muscles: '"Pectoralis major"',
        secondary_muscles: "not json",
      },
    ]);
  });

  // The SQL hard-codes its mapping; these keep it in step with the snapshot
  // the mapper, the filters and the custom-exercise form resolve through.
  test("maps every snapshot muscle to the resolver's name", () => {
    addExercise("all-muscles", {
      primary: wgerMuscles.map((muscle) => muscle.name),
    });

    migrate();

    expect(lists("all-muscles").primary).toEqual(
      wgerMuscles.map((muscle) => muscleDisplayName(muscle)),
    );
  });

  test("maps every WGER equipment name to the resolver's name", () => {
    const ids = Object.keys(WGER_EQUIPMENT_NAMES).map(Number);
    addExercise("all-equipment", {
      equipment: ids.map((id) => WGER_EQUIPMENT_NAMES[id]),
    });

    migrate();

    expect(lists("all-equipment").equipment).toEqual(
      ids.map((id) =>
        canonicalEquipmentName({ id, name: WGER_EQUIPMENT_NAMES[id] }),
      ),
    );
    // Every snapshot entry is covered by the fixture above.
    expect(
      Object.keys(wgerEquipment)
        .map(Number)
        .every((id) => id in WGER_EQUIPMENT_NAMES),
    ).toBe(true);
  });
});
