import { asc, count, countDistinct, eq, inArray, sql } from "drizzle-orm";

import { db } from "@/db/client";
import { chunk, createUuid, groupBy, nowUtc } from "@/db/utils";
import {
  exercises,
  workoutTemplateSets,
  workoutTemplateExercises,
  workoutTemplates,
} from "@/db/schema";
import { mapRowToExercise } from "@/features/exercises/repositories/exerciseRepository";
import type {
  WorkoutTemplate,
  WorkoutTemplateDraft,
  WorkoutTemplateExercise,
  WorkoutTemplateSummary,
} from "@/features/templates/types";

/**
 * Every template's exercises (with the exercise itself) and target sets, in
 * order, keyed by template id; or just one template's. Two queries whatever
 * the number of templates - the list used to cost four per template.
 */
async function loadTemplateExercises(
  templateId?: string,
): Promise<Map<string, WorkoutTemplateExercise[]>> {
  const forTemplate = templateId
    ? eq(workoutTemplateExercises.templateId, templateId)
    : undefined;
  const exerciseRows = await db
    .select({ templateExercise: workoutTemplateExercises, exercise: exercises })
    .from(workoutTemplateExercises)
    .innerJoin(exercises, eq(exercises.id, workoutTemplateExercises.exerciseId))
    .where(forTemplate)
    .orderBy(asc(workoutTemplateExercises.orderIndex));
  if (exerciseRows.length === 0) return new Map();

  const setRows = await db
    .select({ set: workoutTemplateSets })
    .from(workoutTemplateSets)
    .innerJoin(
      workoutTemplateExercises,
      eq(workoutTemplateExercises.id, workoutTemplateSets.templateExerciseId),
    )
    .where(forTemplate)
    .orderBy(asc(workoutTemplateSets.orderIndex));
  const setsByTemplateExercise = groupBy(
    setRows.map((row) => row.set),
    (set) => set.templateExerciseId,
  );

  const hydrated: WorkoutTemplateExercise[] = exerciseRows.map(
    ({ templateExercise, exercise }) => ({
      ...templateExercise,
      exercise: mapRowToExercise(exercise),
      sets: setsByTemplateExercise.get(templateExercise.id) ?? [],
    }),
  );
  return groupBy(hydrated, (row) => row.templateId);
}

/**
 * One template's exercises and target sets, in order. Starting a workout from
 * a template reads its plan through this too.
 */
export async function getTemplateExercises(
  templateId: string,
): Promise<WorkoutTemplateExercise[]> {
  return (await loadTemplateExercises(templateId)).get(templateId) ?? [];
}

/**
 * Names sort case-insensitively ("push day" before "Upper"); the id settles
 * equal names, so the full list and the summaries always agree on the order.
 */
const templateOrder = [
  sql`${workoutTemplates.name} COLLATE NOCASE`,
  asc(workoutTemplates.id),
];

export async function getWorkoutTemplateById(
  id: string,
): Promise<WorkoutTemplate | null> {
  const [template] = await db
    .select()
    .from(workoutTemplates)
    .where(eq(workoutTemplates.id, id))
    .limit(1);
  if (!template) return null;
  return { ...template, exercises: await getTemplateExercises(id) };
}

export async function getWorkoutTemplates(): Promise<WorkoutTemplate[]> {
  const templates = await db
    .select()
    .from(workoutTemplates)
    .orderBy(...templateOrder);
  if (templates.length === 0) return [];
  const exercisesByTemplate = await loadTemplateExercises();
  return templates.map((template) => ({
    ...template,
    exercises: exercisesByTemplate.get(template.id) ?? [],
  }));
}

/**
 * Every template's name and counts, in list order: what Home and the start
 * sheet show, in one query rather than loading every exercise and set.
 */
export async function getTemplateSummaries(): Promise<
  WorkoutTemplateSummary[]
> {
  return db
    .select({
      id: workoutTemplates.id,
      name: workoutTemplates.name,
      exerciseCount: countDistinct(workoutTemplateExercises.id),
      setCount: count(workoutTemplateSets.id),
    })
    .from(workoutTemplates)
    .leftJoin(
      workoutTemplateExercises,
      eq(workoutTemplateExercises.templateId, workoutTemplates.id),
    )
    .leftJoin(
      workoutTemplateSets,
      eq(workoutTemplateSets.templateExerciseId, workoutTemplateExercises.id),
    )
    .groupBy(workoutTemplates.id)
    .orderBy(...templateOrder);
}

export async function deleteWorkoutTemplate(id: string): Promise<void> {
  await db.delete(workoutTemplates).where(eq(workoutTemplates.id, id));
}

/**
 * Creates (`templateId` null) or overwrites a template in one transaction: the
 * template row, then its exercises and target sets replaced wholesale from the
 * draft, in draft order. Returns the template id.
 *
 * Replacing rather than diffing is safe because nothing references a
 * template-exercise or template-set id - sessions point at the template itself.
 * Rows that survive the edit keep their id and `createdAt`, plus the fields the
 * editor does not show (exercise notes, set type), so editing a template can
 * never quietly turn a warmup target into a working set.
 */
export async function saveWorkoutTemplate(
  templateId: string | null,
  draft: WorkoutTemplateDraft,
): Promise<string> {
  const id = templateId ?? createUuid();
  const timestamp = nowUtc();

  const existingExercises = templateId
    ? await db
        .select({
          id: workoutTemplateExercises.id,
          createdAt: workoutTemplateExercises.createdAt,
          notes: workoutTemplateExercises.notes,
        })
        .from(workoutTemplateExercises)
        .where(eq(workoutTemplateExercises.templateId, templateId))
    : [];
  const existingSets =
    existingExercises.length > 0
      ? await db
          .select({
            id: workoutTemplateSets.id,
            createdAt: workoutTemplateSets.createdAt,
            setType: workoutTemplateSets.setType,
          })
          .from(workoutTemplateSets)
          .where(
            inArray(
              workoutTemplateSets.templateExerciseId,
              existingExercises.map((row) => row.id),
            ),
          )
      : [];
  const exerciseById = new Map(
    existingExercises.map((row) => [row.id, row] as const),
  );
  const setById = new Map(existingSets.map((row) => [row.id, row] as const));

  const exerciseRows: (typeof workoutTemplateExercises.$inferInsert)[] = [];
  const setRows: (typeof workoutTemplateSets.$inferInsert)[] = [];
  for (const [exerciseIndex, exercise] of draft.exercises.entries()) {
    const kept =
      exercise.id !== null ? exerciseById.get(exercise.id) : undefined;
    const exerciseRowId = kept?.id ?? createUuid();
    exerciseRows.push({
      id: exerciseRowId,
      templateId: id,
      exerciseId: exercise.exerciseId,
      orderIndex: exerciseIndex,
      notes: kept?.notes ?? null,
      createdAt: kept?.createdAt ?? timestamp,
      updatedAt: timestamp,
    });
    for (const [setIndex, set] of exercise.sets.entries()) {
      const keptSet = set.id !== null ? setById.get(set.id) : undefined;
      setRows.push({
        id: keptSet?.id ?? createUuid(),
        templateExerciseId: exerciseRowId,
        orderIndex: setIndex,
        targetReps: set.targetReps,
        targetWeight: set.targetWeight,
        targetDurationSeconds: set.targetDurationSeconds,
        targetDistance: set.targetDistance,
        setType: keptSet?.setType ?? "normal",
        createdAt: keptSet?.createdAt ?? timestamp,
        updatedAt: timestamp,
      });
    }
  }

  // `db.transaction` on expo-sqlite is synchronous and commits when this
  // callback returns, so nothing in here may await.
  db.transaction((tx) => {
    if (templateId) {
      const existing = tx
        .select({ id: workoutTemplates.id })
        .from(workoutTemplates)
        .where(eq(workoutTemplates.id, templateId))
        .get();
      if (!existing) throw new Error("Template not found");
      tx.update(workoutTemplates)
        .set({
          name: draft.name.trim(),
          description: draft.description,
          updatedAt: timestamp,
        })
        .where(eq(workoutTemplates.id, templateId))
        .run();
      // Cascades to the template sets.
      tx.delete(workoutTemplateExercises)
        .where(eq(workoutTemplateExercises.templateId, templateId))
        .run();
    } else {
      tx.insert(workoutTemplates)
        .values({
          id,
          name: draft.name.trim(),
          description: draft.description,
          createdAt: timestamp,
          updatedAt: timestamp,
        })
        .run();
    }
    for (const batch of chunk(exerciseRows)) {
      tx.insert(workoutTemplateExercises).values(batch).run();
    }
    for (const batch of chunk(setRows)) {
      tx.insert(workoutTemplateSets).values(batch).run();
    }
  });

  return id;
}
