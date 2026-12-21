import { saveCompletedWorkout } from "@/features/workouts/repositories/completedWorkoutRepository";
import { getCompletedWorkoutsByDate } from "@/features/workouts/repositories/workoutHistoryRepository";
import {
  addDraftSet,
  toCompletedWorkoutDraft,
  workoutFormValuesFrom,
} from "@/features/workouts/utils/workoutDraft";

import {
  resetWorkoutTables,
  seedLiveAndDoneWorkouts,
  setRow,
} from "../../helpers/workoutRows";

// The repositories run unchanged on node:sqlite with the real migrations.
jest.mock("@/db/client", () =>
  jest
    .requireActual<
      typeof import("../../helpers/expoDrizzle")
    >("../../helpers/expoDrizzle")
    .createTestDrizzle(),
);

beforeEach(resetWorkoutTables);

describe("saveCompletedWorkout", () => {
  beforeEach(seedLiveAndDoneWorkouts);

  test("the history editor still saves a finished workout", async () => {
    const [done] = await getCompletedWorkoutsByDate("2025-12-31");
    expect(done.id).toBe("done");
    const draft = toCompletedWorkoutDraft(workoutFormValuesFrom(done));
    draft.exercises[0].sets[0].reps = 12;

    const saved = await saveCompletedWorkout("done", draft);

    expect(saved.exercises[0].sets[0].reps).toBe(12);
    expect(setRow("done-1-a")).toEqual({ reps: 12, is_completed: 1 });
  });

  test("a set added in the history editor is saved as a new row", async () => {
    const [done] = await getCompletedWorkoutsByDate("2025-12-31");
    const values = workoutFormValuesFrom(done);
    const blockId = values.exercises[0].id;
    const before = values.exercises[0].sets.map((set) => set.id);
    values.exercises = addDraftSet(values.exercises, blockId);
    const draftId = values.exercises[0].sets.at(-1)?.id;

    const saved = await saveCompletedWorkout(
      "done",
      toCompletedWorkoutDraft(values),
    );

    const savedIds = saved.exercises[0].sets.map((set) => set.id);
    expect(saved.exercises[0].id).toBe(blockId);
    expect(savedIds.slice(0, -1)).toEqual(before);
    expect(savedIds).toHaveLength(before.length + 1);
    expect(savedIds).not.toContain(draftId);
  });
});
