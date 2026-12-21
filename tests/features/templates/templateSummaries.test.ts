import * as client from "@/db/client";
import {
  deleteWorkoutTemplate,
  getTemplateSummaries,
  getWorkoutTemplateById,
  getWorkoutTemplates,
  saveWorkoutTemplate,
} from "@/features/templates/repositories/templateRepository";
import {
  templateDraftFromForm,
  templateFormValuesFrom,
} from "@/features/templates/utils/templateEditorForm";
import {
  countTemplate,
  summarizeTemplate,
} from "@/features/templates/utils/summarizeTemplate";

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

const T = "2026-01-01T00:00:00.000Z";
let counter = 0;

beforeEach(() => {
  // Templates cascade to their exercises and sets.
  executor.exec("DELETE FROM workout_templates; DELETE FROM exercises;");
  executor.run(
    `INSERT INTO exercises (id, name, source, created_at, updated_at) VALUES ('squat', 'Squat', 'custom', ?, ?)`,
    [T, T],
  );
});

/** A template with one exercise per entry, holding that many target sets. */
function addTemplate(id: string, name: string, setsPerExercise: number[]) {
  executor.run(
    `INSERT INTO workout_templates (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)`,
    [id, name, T, T],
  );
  setsPerExercise.forEach((setCount, orderIndex) => {
    const templateExerciseId = `wte-${++counter}`;
    executor.run(
      `INSERT INTO workout_template_exercises (id, template_id, exercise_id, order_index, created_at, updated_at)
       VALUES (?, ?, 'squat', ?, ?, ?)`,
      [templateExerciseId, id, orderIndex, T, T],
    );
    for (let index = 0; index < setCount; index += 1) {
      executor.run(
        `INSERT INTO workout_template_sets (id, template_exercise_id, order_index, target_reps, created_at, updated_at)
         VALUES (?, ?, ?, 5, ?, ?)`,
        [`wts-${++counter}`, templateExerciseId, index, T, T],
      );
    }
  });
}

test("summaries count and order templates exactly like the full list", async () => {
  addTemplate("t-upper", "Upper", [3, 4, 2]);
  addTemplate("t-push", "push day", [5]);
  addTemplate("t-empty", "Empty", []);
  addTemplate("t-legs", "Legs", [0, 3]);
  // Same name: the id decides, in both lists.
  addTemplate("t-push-2", "Push day", [1, 1]);

  const full = await getWorkoutTemplates();
  const before = statementCount();
  const summaries = await getTemplateSummaries();
  expect(statementCount() - before).toBe(1);

  expect(summaries).toEqual(
    full.map((template) => ({
      id: template.id,
      name: template.name,
      ...countTemplate(template),
    })),
  );
  expect(summaries.map((summary) => summary.id)).toEqual([
    "t-empty",
    "t-legs",
    "t-push",
    "t-push-2",
    "t-upper",
  ]);
  expect(summaries.map(summarizeTemplate)).toEqual([
    "0 EX · 0 SETS",
    "2 EX · 3 SETS",
    "1 EX · 5 SETS",
    "2 EX · 2 SETS",
    "3 EX · 9 SETS",
  ]);
});

test("a deleted template leaves the summaries", async () => {
  addTemplate("t-a", "A", [1]);
  addTemplate("t-b", "B", [2]);
  await deleteWorkoutTemplate("t-a");
  expect(await getTemplateSummaries()).toEqual([
    { id: "t-b", name: "B", exerciseCount: 1, setCount: 2 },
  ]);
});

test("summarizeTemplate says SET for exactly one", () => {
  expect(summarizeTemplate({ exerciseCount: 1, setCount: 1 })).toBe(
    "1 EX · 1 SET",
  );
});

test("the editor's local ids save as new rows; stored ids keep their rows", async () => {
  addTemplate("t-a", "A", [2]);
  const template = await getWorkoutTemplateById("t-a");
  if (!template) throw new Error("missing template");
  const [kept, removed] = template.exercises[0].sets;

  const values = templateFormValuesFrom(template);
  const sets = values.exercises[0].sets;
  values.exercises[0].sets = [
    { ...sets[0], repsText: "8" },
    { ...sets[1], id: "local-new", repsText: "3" },
  ];
  await saveWorkoutTemplate("t-a", templateDraftFromForm(values));

  const saved = await getWorkoutTemplateById("t-a");
  const savedSets = saved?.exercises[0].sets ?? [];
  expect(savedSets.map((set) => set.targetReps)).toEqual([8, 3]);
  expect(savedSets[0].id).toBe(kept.id);
  expect(savedSets[1].id).not.toBe("local-new");
  expect(savedSets.map((set) => set.id)).not.toContain(removed.id);
  expect(saved?.exercises[0].id).toBe(template.exercises[0].id);
});
