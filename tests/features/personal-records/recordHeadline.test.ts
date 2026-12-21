import type { PersonalRecordEntry } from "@/features/personal-records/types";
import { recordHeadline } from "@/features/personal-records/recordHeadline";

function entry(
  weight: number | null,
  reps: number | null,
): PersonalRecordEntry {
  return {
    weight,
    reps,
    volume: null,
    achievedAt: "2026-01-01T00:00:00.000Z",
    workoutSessionId: "s-1",
  };
}

describe("recordHeadline", () => {
  test("the heaviest set, with its reps", () => {
    expect(
      recordHeadline({ heaviestWeight: entry(100, 5), mostReps: null }, "kg"),
    ).toBe("100 kg × 5");
  });

  test("in the user's unit", () => {
    expect(
      recordHeadline(
        { heaviestWeight: entry(100, null), mostReps: null },
        "lb",
      ),
    ).toBe("220.46 lb");
  });

  test("most reps when nothing was weighted", () => {
    expect(
      recordHeadline({ heaviestWeight: null, mostReps: entry(null, 20) }, "kg"),
    ).toBe("20 reps");
  });

  test("a dash when there is no record", () => {
    expect(recordHeadline({ heaviestWeight: null, mostReps: null }, "kg")).toBe(
      "—",
    );
  });
});
