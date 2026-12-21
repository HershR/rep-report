import {
  parseRepsText,
  targetRepsSchema,
  templateDraftFromEditor,
  templateEditorSetSchema,
  type TemplateEditorValue,
} from "@/features/templates/utils/templateEditorForm";

function editorSet(repsText: string) {
  return {
    localId: "local-1",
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

test("templateDraftFromEditor turns set text into numbers", () => {
  const value: TemplateEditorValue = {
    name: "Push",
    description: null,
    exercises: [
      {
        id: "tx-1",
        localId: "local-x",
        exerciseId: "ex-1",
        exerciseName: "Bench press",
        trackingType: "weight_reps",
        orderIndex: 0,
        sets: [
          { ...editorSet("8"), id: "set-1", weightText: "60" },
          { ...editorSet(""), localId: "local-2", weightText: "" },
        ],
      },
    ],
  };
  expect(templateDraftFromEditor(value).exercises[0].sets).toEqual([
    {
      id: "set-1",
      targetReps: 8,
      targetWeight: 60,
      targetDurationSeconds: null,
      targetDistance: null,
    },
    {
      id: null,
      targetReps: null,
      targetWeight: null,
      targetDurationSeconds: null,
      targetDistance: null,
    },
  ]);
});
