import type { WorkoutTemplate } from "@/features/templates/types";
import {
  parseRepsText,
  targetRepsSchema,
  templateDraftFromForm,
  templateEditorSetSchema,
  templateFormValuesFrom,
  type TemplateEditorFormValues,
} from "@/features/templates/utils/templateEditorForm";

function editorSet(repsText: string) {
  return {
    id: "local-1",
    repsText,
    weightText: "",
    durationText: "",
    distanceText: "",
  };
}

describe("parseRepsText", () => {
  test.each([
    ["8", 8],
    [" 12 ", 12],
    ["100", 100],
  ])("%p is %p reps", (text, reps) => {
    expect(parseRepsText(text)).toBe(reps);
  });

  test.each(["", "  ", "0", "1.5", "8.", "1e3", "-5", "0x10", "8,5", "ten"])(
    "%p is not a rep count",
    (text) => {
      expect(parseRepsText(text)).toBeNull();
    },
  );
});

describe("template set reps validation", () => {
  test.each(["", "8", " 12 "])("accepts %p", (repsText) => {
    expect(templateEditorSetSchema.safeParse(editorSet(repsText)).success).toBe(
      true,
    );
  });

  test.each(["1.5", "1e3", "0", "-1", "abc"])("rejects %p", (repsText) => {
    const parsed = templateEditorSetSchema.safeParse(editorSet(repsText));
    expect(parsed.success).toBe(false);
  });

  test("the numeric target schema takes whole numbers from 1, or null", () => {
    expect(targetRepsSchema.safeParse(null).success).toBe(true);
    expect(targetRepsSchema.safeParse(5).success).toBe(true);
    expect(targetRepsSchema.safeParse(0).success).toBe(false);
    expect(targetRepsSchema.safeParse(2.5).success).toBe(false);
  });
});

test("templateDraftFromForm turns set text into numbers and keeps every id", () => {
  const value: TemplateEditorFormValues = {
    name: "  Push ",
    description: "  ",
    exercises: [
      {
        id: "tx-1",
        exerciseId: "ex-1",
        exerciseName: "Bench press",
        trackingType: "weight_reps",
        sets: [
          { ...editorSet("8"), id: "set-1", weightText: "60" },
          { ...editorSet(""), id: "local-2", weightText: "" },
        ],
      },
    ],
  };
  const draft = templateDraftFromForm(value);
  expect(draft.name).toBe("Push");
  expect(draft.description).toBeNull();
  // A local id is passed through: the repository saves it as a new row.
  expect(draft.exercises[0].sets).toEqual([
    {
      id: "set-1",
      targetReps: 8,
      targetWeight: 60,
      targetDurationSeconds: null,
      targetDistance: null,
    },
    {
      id: "local-2",
      targetReps: null,
      targetWeight: null,
      targetDurationSeconds: null,
      targetDistance: null,
    },
  ]);
});

test("templateFormValuesFrom loads a template with its row ids, and round-trips", () => {
  const T = "2026-03-10T15:00:00.000Z";
  const template = {
    id: "t-1",
    name: "Push",
    description: null,
    createdAt: T,
    updatedAt: T,
    exercises: [
      {
        id: "tx-1",
        templateId: "t-1",
        exerciseId: "ex-1",
        orderIndex: 3,
        notes: null,
        createdAt: T,
        updatedAt: T,
        exercise: { name: "Bench press", trackingType: "weight_reps" },
        sets: [
          {
            id: "ts-1",
            templateExerciseId: "tx-1",
            orderIndex: 0,
            // Older templates could store 0 reps: opened as no target.
            targetReps: 0,
            targetWeight: 60,
            targetDurationSeconds: null,
            targetDistance: null,
            setType: "normal",
            createdAt: T,
            updatedAt: T,
          },
        ],
      },
    ],
  } as unknown as WorkoutTemplate;

  const values = templateFormValuesFrom(template);
  expect(values.exercises[0]).toMatchObject({
    id: "tx-1",
    exerciseName: "Bench press",
    sets: [{ id: "ts-1", repsText: "", weightText: "60" }],
  });
  expect(templateDraftFromForm(values).exercises).toEqual([
    {
      id: "tx-1",
      exerciseId: "ex-1",
      sets: [
        {
          id: "ts-1",
          targetReps: null,
          targetWeight: 60,
          targetDurationSeconds: null,
          targetDistance: null,
        },
      ],
    },
  ]);
  expect(templateFormValuesFrom(null)).toEqual({
    name: "",
    description: "",
    exercises: [],
  });
});
