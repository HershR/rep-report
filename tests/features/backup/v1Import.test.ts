import {
  isEmptyV1Import,
  parseV1Duration,
  parseV1Tables,
  planV1Import,
  summarizeV1Import,
  v1ImportMessage,
  type V1ImportContext,
  type V1RawTables,
} from "@/features/backup/v1Import";

// TZ is America/New_York (tests/setup/globalSetup.js).
const NOW = "2026-12-21T15:00:00.000Z";
const LB = 0.45359237;

function emptyTables(): V1RawTables {
  return {
    exercises: [],
    workouts: [],
    workout_sets: [],
    routines: [],
    routine_exercises: [],
    weight_history: [],
    user_settings: [],
  };
}

function context(overrides: Partial<V1ImportContext> = {}): V1ImportContext {
  let next = 0;
  return {
    existingExercises: new Map(),
    profileDateOfBirth: undefined,
    now: NOW,
    createId: () => `id-${++next}`,
    ...overrides,
  };
}

const bench = {
  id: 73,
  name: "Bench Press",
  category: "Chest",
  image: "https://wger.de/bench.png",
  is_favorite: 1,
};
const run = {
  id: 9,
  name: "Run",
  category: "Cardio",
  image: null,
  is_favorite: 0,
};

function workout(
  id: number,
  date: string,
  dateCreated: string,
  exerciseId = bench.id,
  extra: Record<string, unknown> = {},
) {
  return {
    id,
    date_created: dateCreated,
    last_updated: dateCreated,
    date,
    mode: 0,
    notes: null,
    routine_id: null,
    exercise_id: exerciseId,
    ...extra,
  };
}

function set(
  id: number,
  workoutId: number,
  order: number,
  values: { reps?: number | null; weight?: number | null; duration?: string },
) {
  return {
    id,
    workout_id: workoutId,
    order,
    reps: values.reps ?? null,
    weight: values.weight ?? null,
    duration: values.duration ?? null,
  };
}

describe("parseV1Duration", () => {
  test.each([
    ["00:30:00", 1800],
    ["01:02:03", 3723],
    ["00:00130", 130], // padded from typed digits
    ["45", 45],
    ["00:00:00", null],
    ["", null],
    [null, null],
    ["1:2:3:4", null],
    ["ab:cd", null],
  ])("%p → %p", (input, expected) => {
    expect(parseV1Duration(input)).toBe(expected);
  });
});

describe("planV1Import", () => {
  test("groups a day's entries into one completed workout, pounds in kg", () => {
    const raw = emptyTables();
    raw.exercises = [bench, run];
    raw.workouts = [
      // Logged in the gym on 2025-06-02, 10:00 and 10:40 New York time.
      workout(1, "2025-06-02", "2025-06-02T14:00:00.000Z"),
      workout(2, "2025-06-02", "2025-06-02T14:40:00.000Z", run.id, {
        mode: 1,
        notes: " easy pace ",
      }),
    ];
    raw.workout_sets = [
      set(11, 1, 1, { reps: 8, weight: 135 }),
      set(10, 1, 0, { reps: 10, weight: 135 }),
      set(12, 2, 0, { duration: "00:20:00" }),
    ];

    const plan = planV1Import(parseV1Tables(raw), context());

    expect(plan.sessions).toEqual([
      expect.objectContaining({
        name: "Workout",
        status: "completed",
        templateId: null,
        startedAt: "2025-06-02T14:00:00.000Z",
        completedAt: "2025-06-02T14:40:00.000Z",
        durationSeconds: 2400,
      }),
    ]);
    const [session] = plan.sessions;
    expect(
      plan.sessionExercises.map((row) => [row.workoutSessionId, row.notes]),
    ).toEqual([
      [session.id, null],
      [session.id, "easy pace"],
    ]);
    // Set order follows v1's `order`, not the row id.
    const [benchEntry, runEntry] = plan.sessionExercises;
    expect(
      plan.sets
        .filter((row) => row.workoutSessionExerciseId === benchEntry.id)
        .map((row) => [row.orderIndex, row.reps, row.weight]),
    ).toEqual([
      [0, 10, 135 * LB],
      [1, 8, 135 * LB],
    ]);
    expect(
      plan.sets.filter((row) => row.workoutSessionExerciseId === runEntry.id),
    ).toEqual([
      expect.objectContaining({
        reps: null,
        weight: null,
        durationSeconds: 1200,
        isCompleted: true,
      }),
    ]);
  });

  test("a back-dated day is placed at noon on that day", () => {
    const raw = emptyTables();
    raw.exercises = [bench];
    // Logged on 5 June for 1 June.
    raw.workouts = [workout(1, "2025-06-01", "2025-06-05T23:00:00.000Z")];
    raw.workout_sets = [set(1, 1, 0, { reps: 5, weight: 100 })];

    const [session] = planV1Import(parseV1Tables(raw), context()).sessions;

    expect(session.startedAt).toBe("2025-06-01T16:00:00.000Z"); // noon EDT
    expect(session.completedAt).toBe(session.startedAt);
    expect(session.durationSeconds).toBe(0);
  });

  test("routines become templates seeded from the latest logged sets", () => {
    const raw = emptyTables();
    raw.exercises = [bench, run];
    raw.routines = [
      {
        id: 4,
        name: "Push day",
        description: "",
        date_created: "2025-05-01T12:00:00.000Z",
        last_updated: "2025-05-02T12:00:00.000Z",
      },
    ];
    raw.routine_exercises = [
      { id: 2, routine_id: 4, exercise_id: run.id, order: 1 },
      { id: 1, routine_id: 4, exercise_id: bench.id, order: 0 },
    ];
    raw.workouts = [
      workout(1, "2025-06-01", "2025-06-01T14:00:00.000Z", bench.id, {
        routine_id: 4,
      }),
      workout(2, "2025-06-08", "2025-06-08T14:00:00.000Z", bench.id, {
        routine_id: 4,
      }),
    ];
    raw.workout_sets = [
      set(1, 1, 0, { reps: 5, weight: 100 }),
      set(2, 2, 0, { reps: 5, weight: 115 }),
      set(3, 2, 1, { reps: 4, weight: 115 }),
    ];

    const plan = planV1Import(parseV1Tables(raw), context());

    expect(plan.templates).toEqual([
      expect.objectContaining({
        name: "Push day",
        description: null,
        createdAt: "2025-05-01T12:00:00.000Z",
        updatedAt: "2025-05-02T12:00:00.000Z",
      }),
    ]);
    const exerciseIdByWger = new Map(
      plan.newExercises.map((row) => [row.wgerExerciseId, row.id]),
    );
    expect(plan.templateExercises.map((row) => row.exerciseId)).toEqual([
      exerciseIdByWger.get(bench.id),
      exerciseIdByWger.get(run.id),
    ]);
    const [benchTemplate, runTemplate] = plan.templateExercises;
    expect(
      plan.templateSets
        .filter((row) => row.templateExerciseId === benchTemplate.id)
        .map((row) => [row.targetReps, row.targetWeight]),
    ).toEqual([
      [5, 115 * LB],
      [4, 115 * LB],
    ]);
    // Never logged: one empty set to fill in.
    expect(
      plan.templateSets.filter(
        (row) => row.templateExerciseId === runTemplate.id,
      ),
    ).toEqual([
      expect.objectContaining({
        targetReps: null,
        targetWeight: null,
        targetDurationSeconds: null,
      }),
    ]);
    // A day logged entirely from one routine takes its name and template.
    expect(plan.sessions.map((row) => [row.name, row.templateId])).toEqual([
      ["Push day", plan.templates[0].id],
      ["Push day", plan.templates[0].id],
    ]);
  });

  test("reuses local exercises and bookmarks the ones saved in v1", () => {
    const raw = emptyTables();
    raw.exercises = [bench, run, { ...run, id: 10, name: "Unused" }];
    raw.workouts = [
      workout(1, "2025-06-01", "2025-06-01T14:00:00.000Z"),
      workout(2, "2025-06-01", "2025-06-01T14:30:00.000Z", run.id),
    ];

    const plan = planV1Import(
      parseV1Tables(raw),
      context({
        existingExercises: new Map([
          [bench.id, { id: "local-bench", isFavorite: false }],
        ]),
      }),
    );

    expect(plan.exerciseIdsToFavorite).toEqual(["local-bench"]);
    expect(plan.sessionExercises[0].exerciseId).toBe("local-bench");
    // Only the run is new; the unused, unsaved exercise is left behind.
    expect(plan.newExercises).toEqual([
      expect.objectContaining({
        wgerExerciseId: run.id,
        source: "wger",
        name: "Run",
        isFavorite: false,
        // Logged with reps in v1, so it stays reps, whatever the category.
        trackingType: "weight_reps",
      }),
    ]);
  });

  test("tracking type: timed history wins, else the category", () => {
    const raw = emptyTables();
    raw.exercises = [
      { ...bench, id: 1, category: "Chest" },
      { ...run, id: 2, category: "Cardio", is_favorite: 1 },
      { ...bench, id: 3, category: "Legs" },
    ];
    raw.workouts = [
      workout(1, "2025-06-01", "2025-06-01T14:00:00.000Z", 3, { mode: 1 }),
    ];

    const tracking = new Map(
      planV1Import(parseV1Tables(raw), context()).newExercises.map((row) => [
        row.wgerExerciseId,
        row.trackingType,
      ]),
    );

    // Never logged, so the category decides.
    expect(tracking.get(1)).toBe("weight_reps");
    expect(tracking.get(2)).toBe("duration_distance");
    // Logged timed in v1, even though "Legs" would mean reps.
    expect(tracking.get(3)).toBe("duration_distance");
  });

  test("skips bad rows and what depends on them", () => {
    const raw = emptyTables();
    raw.exercises = [bench, { id: "x", name: 5 }];
    raw.workouts = [
      // An old v1 migration wrote the text 'routine_id' into this column.
      workout(1, "2025-06-01", "2025-06-01T14:00:00.000Z", bench.id, {
        routine_id: "routine_id",
      }),
      workout(2, "not a date", "2025-06-01T14:00:00.000Z"),
      workout(3, "2025-06-02", "2025-06-02T14:00:00.000Z", 999),
    ];
    raw.workout_sets = [
      set(1, 1, 0, { reps: 5, weight: 100 }),
      set(2, 1, 1, { reps: 0, weight: 0 }), // nothing logged
      { id: 3, workout_id: 1 },
    ];

    const plan = planV1Import(parseV1Tables(raw), context());

    expect(plan.sessions).toHaveLength(1);
    expect(plan.sessions[0].templateId).toBeNull();
    expect(plan.sets).toHaveLength(1);
  });

  test("weight history and height become measurements; birth date fills a blank profile", () => {
    const raw = emptyTables();
    raw.weight_history = [
      { id: 1, weight: 180, date_created: "2025-06-01T12:00:00.000Z" },
      { id: 2, weight: 0, date_created: "2025-06-02T12:00:00.000Z" },
      { id: 3, weight: 181, date_created: "garbage" },
    ];
    raw.user_settings = [
      { key: "height", value: "180.34" },
      // Picked as 4 May 1998 in New York, stored as a UTC instant.
      { key: "dob", value: "1998-05-04T04:00:00.000Z" },
    ];

    const plan = planV1Import(
      parseV1Tables(raw),
      context({ profileDateOfBirth: null }),
    );

    expect(
      plan.measurements.map((row) => [
        row.measurementType,
        row.value,
        row.measuredAt,
      ]),
    ).toEqual([
      ["weight", 180 * LB, "2025-06-01T12:00:00.000Z"],
      ["height", 180.34, NOW],
    ]);
    expect(plan.dateOfBirth).toBe("1998-05-04");
    expect(summarizeV1Import(plan)).toEqual({
      workouts: 0,
      templates: 0,
      weighIns: 1,
    });

    // No profile yet, or one that has a birth date: leave it alone.
    expect(planV1Import(parseV1Tables(raw), context()).dateOfBirth).toBeNull();
    expect(
      planV1Import(
        parseV1Tables(raw),
        context({ profileDateOfBirth: "1990-01-01" }),
      ).dateOfBirth,
    ).toBeNull();
  });

  test("an empty v1 file plans nothing", () => {
    expect(
      isEmptyV1Import(planV1Import(parseV1Tables(emptyTables()), context())),
    ).toBe(true);
  });
});

describe("v1ImportMessage", () => {
  test.each([
    [
      { workouts: 34, templates: 2, weighIns: 12 },
      "Brought over 34 workouts, 2 templates and 12 weigh-ins from v1.",
    ],
    [
      { workouts: 1, templates: 0, weighIns: 1 },
      "Brought over 1 workout and 1 weigh-in from v1.",
    ],
    [
      { workouts: 0, templates: 1, weighIns: 0 },
      "Brought over 1 template from v1.",
    ],
    [
      { workouts: 0, templates: 0, weighIns: 0 },
      "Brought over your saved exercises from v1.",
    ],
  ])("%j", (summary, expected) => {
    expect(v1ImportMessage(summary)).toBe(expected);
  });
});
