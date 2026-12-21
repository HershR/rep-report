import * as client from "@/db/client";
import {
  exercises,
  workoutSessionExercises,
  workoutSessions,
  workoutSets,
  workoutTemplateExercises,
  workoutTemplateSets,
  workoutTemplates,
} from "@/db/schema";
import {
  deleteCustomExercise,
  ensureLocalExercise,
  getExerciseById,
  getExerciseUsage,
  getFavoriteExercises,
  listLibraryExercises,
  saveFavoriteExercise,
  updateCustomExercise,
} from "@/features/exercises/repositories/exerciseRepository";
import type { RemoteExercise } from "@/features/exercises/types";

import type { TestDrizzle } from "../../helpers/expoDrizzle";

// The repository runs unchanged on node:sqlite with the real migrations.
jest.mock("@/db/client", () =>
  jest
    .requireActual<
      typeof import("../../helpers/expoDrizzle")
    >("../../helpers/expoDrizzle")
    .createTestDrizzle(),
);

const { db, executor } = client as unknown as TestDrizzle;

const T = "2026-01-01T00:00:00.000Z";

beforeEach(() => {
  executor.exec(
    "DELETE FROM workout_sessions; DELETE FROM workout_templates; DELETE FROM exercises;",
  );
});

function remote(wgerExerciseId: number, name: string): RemoteExercise {
  return {
    wgerExerciseId,
    name,
    description: null,
    category: "Chest",
    equipment: ["Barbell"],
    primaryMuscles: ["Chest"],
    secondaryMuscles: [],
    imageUrl: null,
    trackingType: "weight_reps",
  };
}

function seedCustom(id: string, name = id): void {
  db.insert(exercises)
    .values({
      id,
      name,
      source: "custom",
      isFavorite: true,
      createdAt: T,
      updatedAt: T,
    })
    .run();
}

function seedWorkoutUsing(sessionId: string, exerciseId: string): void {
  db.insert(workoutSessions)
    .values({
      id: sessionId,
      name: sessionId,
      startedAt: T,
      completedAt: T,
      status: "completed",
      createdAt: T,
      updatedAt: T,
    })
    .run();
  db.insert(workoutSessionExercises)
    .values({
      id: `${sessionId}-${exerciseId}`,
      workoutSessionId: sessionId,
      exerciseId,
      orderIndex: 0,
      createdAt: T,
      updatedAt: T,
    })
    .run();
  db.insert(workoutSets)
    .values({
      id: `${sessionId}-${exerciseId}-set`,
      workoutSessionExerciseId: `${sessionId}-${exerciseId}`,
      orderIndex: 0,
      reps: 5,
      weight: 100,
      isCompleted: true,
      createdAt: T,
      updatedAt: T,
    })
    .run();
}

function seedTemplateUsing(templateId: string, exerciseIds: string[]): void {
  db.insert(workoutTemplates)
    .values({ id: templateId, name: templateId, createdAt: T, updatedAt: T })
    .run();
  exerciseIds.forEach((exerciseId, index) => {
    const id = `${templateId}-${exerciseId}`;
    db.insert(workoutTemplateExercises)
      .values({
        id,
        templateId,
        exerciseId,
        orderIndex: index,
        createdAt: T,
        updatedAt: T,
      })
      .run();
    db.insert(workoutTemplateSets)
      .values({
        id: `${id}-set`,
        templateExerciseId: id,
        orderIndex: 0,
        targetReps: 8,
        createdAt: T,
        updatedAt: T,
      })
      .run();
  });
}

describe("ensureLocalExercise (review A14)", () => {
  test("gives a WGER exercise a local row without bookmarking it", async () => {
    const local = await ensureLocalExercise(remote(1, "Bench Press"));
    expect(local).toMatchObject({
      wgerExerciseId: 1,
      source: "wger",
      isFavorite: false,
      archivedAt: null,
    });
    expect(await getFavoriteExercises()).toEqual([]);
  });

  test("reuses the existing row and keeps its saved state", async () => {
    const saved = await saveFavoriteExercise(remote(1, "Bench Press"));
    const again = await ensureLocalExercise(remote(1, "Bench press (new)"));
    expect(again.id).toBe(saved.id);
    expect(again.isFavorite).toBe(true);
    expect(again.name).toBe("Bench press (new)");
  });

  test("saving after logging bookmarks the same row", async () => {
    const logged = await ensureLocalExercise(remote(1, "Bench Press"));
    const saved = await saveFavoriteExercise(remote(1, "Bench Press"));
    expect(saved.id).toBe(logged.id);
    expect(saved.isFavorite).toBe(true);
  });
});

describe("listLibraryExercises (review A13)", () => {
  test("lists saved, custom and used exercises by name, and nothing else", async () => {
    await saveFavoriteExercise(remote(1, "bench press"));
    seedCustom("custom", "Sled push");
    const logged = await ensureLocalExercise(remote(2, "Deadlift"));
    seedWorkoutUsing("w1", logged.id);
    const planned = await ensureLocalExercise(remote(3, "Curl"));
    seedTemplateUsing("t1", [planned.id]);
    // A local row that is none of these: un-saved before it was ever used.
    await ensureLocalExercise(remote(4, "Unused"));

    const names = (await listLibraryExercises()).map((item) => item.name);
    expect(names).toEqual(["bench press", "Curl", "Deadlift", "Sled push"]);
  });

  test("leaves archived exercises out", async () => {
    seedCustom("gone", "Gone");
    seedWorkoutUsing("w1", "gone");
    expect(await deleteCustomExercise("gone")).toBe("archived");
    expect(await listLibraryExercises()).toEqual([]);
    expect(await getFavoriteExercises()).toEqual([]);
  });
});

describe("deleteCustomExercise", () => {
  test("an unused exercise is deleted outright", async () => {
    seedCustom("solo");
    expect(await deleteCustomExercise("solo")).toBe("deleted");
    expect(await getExerciseById("solo")).toBeNull();
  });

  test("templates lose it and are marked changed; the rest of the template stays", async () => {
    seedCustom("solo");
    seedCustom("other");
    seedTemplateUsing("t1", ["solo", "other"]);
    expect(await getExerciseUsage("solo")).toEqual({
      workoutCount: 0,
      templateCount: 1,
    });

    expect(await deleteCustomExercise("solo")).toBe("deleted");
    expect(
      executor.all(
        "SELECT exercise_id FROM workout_template_exercises WHERE template_id = 't1'",
      ),
    ).toEqual([{ exercise_id: "other" }]);
    // The removed exercise's planned sets went with it.
    expect(
      executor.all(
        "SELECT id FROM workout_template_sets WHERE template_exercise_id = 't1-solo'",
      ),
    ).toEqual([]);
    const [template] = executor.all<{ updated_at: string }>(
      "SELECT updated_at FROM workout_templates WHERE id = 't1'",
    );
    expect(template.updated_at).not.toBe(T);
  });

  test("a logged exercise is archived and its history kept", async () => {
    seedCustom("logged", "Logged");
    seedWorkoutUsing("w1", "logged");
    seedWorkoutUsing("w2", "logged");
    expect(await getExerciseUsage("logged")).toEqual({
      workoutCount: 2,
      templateCount: 0,
    });

    expect(await deleteCustomExercise("logged")).toBe("archived");
    const archived = await getExerciseById("logged");
    expect(archived?.archivedAt).not.toBeNull();
    expect(archived?.isFavorite).toBe(false);
    expect(
      executor.all(
        "SELECT id FROM workout_sets WHERE workout_session_exercise_id = 'w1-logged'",
      ),
    ).toHaveLength(1);

    // Archived is final: it can't be deleted or edited again.
    await expect(deleteCustomExercise("logged")).rejects.toThrow();
    await expect(
      updateCustomExercise("logged", { name: "Back" }),
    ).rejects.toThrow();
  });

  test("WGER exercises can't be deleted or edited here", async () => {
    const wger = await saveFavoriteExercise(remote(1, "Bench Press"));
    await expect(deleteCustomExercise(wger.id)).rejects.toThrow();
    await expect(
      updateCustomExercise(wger.id, { name: "Mine" }),
    ).rejects.toThrow();
    expect((await getExerciseById(wger.id))?.name).toBe("Bench Press");
  });
});

test("updateCustomExercise edits a custom exercise", async () => {
  seedCustom("mine", "Mine");
  const updated = await updateCustomExercise("mine", {
    name: "Renamed",
    category: "Legs",
    primaryMuscles: ["Quads"],
    trackingType: "duration_distance",
  });
  expect(updated).toMatchObject({
    name: "Renamed",
    category: "Legs",
    primaryMuscles: ["Quads"],
    trackingType: "duration_distance",
    isFavorite: true,
  });
});
