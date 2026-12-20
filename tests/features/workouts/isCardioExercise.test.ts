import { isCardioExercise } from "@/features/workouts/utils/isCardioExercise";

describe("isCardioExercise", () => {
  test.each([
    ["Cardio", "Rowing machine"],
    ["Cardio", "Jumping jacks"],
    ["Cardio", "Stair climber"],
    [null, "Running"],
    [null, "Treadmill run"],
    [null, "Stationary bike"],
    [null, "Cycle ergometer"],
    [null, "Cardio circuit"],
  ])("category %p, %p is cardio", (category, name) => {
    expect(isCardioExercise(category, name)).toBe(true);
  });

  test.each([
    ["Chest", "Bench Press"],
    ["Legs", "Squat"],
    [null, "Deadlift"],
    ["Arms", "Biceps Curl"],
  ])("category %p, %p is not cardio", (category, name) => {
    expect(isCardioExercise(category, name)).toBe(false);
  });

  // Review H2: matching bare substrings ("row", "run") of the name catches
  // strength exercises, which are then silently left out of personal records
  // and progress charts.
  test.failing.each([
    ["Back", "Barbell Row"],
    ["Abs", "Crunches"],
    ["Chest", "Narrow Grip Bench Press"],
  ])("category %p, %p is not cardio (review H2)", (category, name) => {
    expect(isCardioExercise(category, name)).toBe(false);
  });
});
