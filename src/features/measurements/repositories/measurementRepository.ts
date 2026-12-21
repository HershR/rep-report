import { asc, eq, getTableColumns, sql } from "drizzle-orm";

import { db } from "@/db/client";
import { createUuid, nowUtc } from "@/db/utils";
import { measurements } from "@/db/schema";
import {
  isSupportedMeasurementType as isSupportedType,
  type LatestMeasurements,
  type Measurement,
  SUPPORTED_MEASUREMENT_TYPES,
  type SupportedMeasurementType,
} from "@/features/measurements/types";

export type { SupportedMeasurementType };
export { SUPPORTED_MEASUREMENT_TYPES };

/*
 * Measurements are stored canonically like every other quantity: body weight
 * in kg, every length in cm. The type says which, so no unit is stored.
 */

function assertPositiveValue(value: number): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error("Measurement value must be a positive number");
  }
}

/** `value` is canonical: kg for weight, cm for every other type. */
export async function createMeasurement(input: {
  measurementType: SupportedMeasurementType;
  value: number;
  measuredAt?: string;
  notes?: string | null;
}): Promise<Measurement> {
  if (!isSupportedType(input.measurementType)) {
    throw new Error("Unsupported measurement type");
  }
  assertPositiveValue(input.value);

  const timestamp = nowUtc();
  const [row] = await db
    .insert(measurements)
    .values({
      id: createUuid(),
      measurementType: input.measurementType,
      value: input.value,
      measuredAt: input.measuredAt ?? timestamp,
      notes: input.notes ?? null,
      createdAt: timestamp,
      updatedAt: timestamp,
    })
    .returning();
  if (!row) throw new Error("Failed to save the measurement");
  return row;
}

/**
 * One type's history, oldest first. Entries logged at the same instant keep
 * the order they were written in (then id), so the last entry is always the
 * one `getLatestMeasurements` picks.
 */
export async function listMeasurements(
  measurementType: SupportedMeasurementType = "weight",
): Promise<Measurement[]> {
  return db
    .select()
    .from(measurements)
    .where(eq(measurements.measurementType, measurementType))
    .orderBy(
      asc(measurements.measuredAt),
      asc(measurements.createdAt),
      asc(measurements.id),
    );
}

/**
 * The latest entry of every type that has one, in a single query. Ties on
 * `measured_at` go to the entry written last (then the higher id), matching
 * the end of `listMeasurements`.
 */
export async function getLatestMeasurements(): Promise<LatestMeasurements> {
  const ranked = db
    .select({
      ...getTableColumns(measurements),
      rank: sql<number>`row_number() over (
        partition by ${measurements.measurementType}
        order by ${measurements.measuredAt} desc, ${measurements.createdAt} desc, ${measurements.id} desc
      )`.as("rank"),
    })
    .from(measurements)
    .as("ranked");

  const rows = await db.select().from(ranked).where(eq(ranked.rank, 1));

  const latest: LatestMeasurements = {};
  for (const row of rows) {
    latest[row.measurementType] = {
      id: row.id,
      measurementType: row.measurementType,
      value: row.value,
      measuredAt: row.measuredAt,
      notes: row.notes,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
  return latest;
}

/** Corrects an entry. `value` is canonical (kg for weight, cm otherwise). */
export async function updateMeasurement(
  id: string,
  input: { value: number; measuredAt?: string },
): Promise<Measurement> {
  assertPositiveValue(input.value);
  const [row] = await db
    .update(measurements)
    .set({
      value: input.value,
      measuredAt: input.measuredAt,
      updatedAt: nowUtc(),
    })
    .where(eq(measurements.id, id))
    .returning();
  if (!row) throw new Error("Measurement not found");
  return row;
}

export async function deleteMeasurement(id: string): Promise<void> {
  await db.delete(measurements).where(eq(measurements.id, id));
}
