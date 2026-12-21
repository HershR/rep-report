import { asc, desc, eq } from "drizzle-orm";

import { db } from "@/db/client";
import { createUuid, nowUtc } from "@/db/utils";
import { measurements } from "@/db/schema";
import {
  isSupportedMeasurementType as isSupportedType,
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

/** One type's history, oldest first. */
export async function listMeasurements(
  measurementType: SupportedMeasurementType = "weight",
): Promise<Measurement[]> {
  return db
    .select()
    .from(measurements)
    .where(eq(measurements.measurementType, measurementType))
    .orderBy(asc(measurements.measuredAt));
}

export async function getLatestMeasurementByType(
  measurementType: SupportedMeasurementType,
): Promise<Measurement | null> {
  const [row] = await db
    .select()
    .from(measurements)
    .where(eq(measurements.measurementType, measurementType))
    .orderBy(desc(measurements.measuredAt))
    .limit(1);
  return row ?? null;
}

/** Corrects an entry. `value` is canonical (kg for weight, cm otherwise). */
export async function updateMeasurement(
  id: string,
  input: { value: number; measuredAt?: string },
): Promise<Measurement> {
  assertPositiveValue(input.value);
  const [row] = await db
    .update(measurements)
    .set({ value: input.value, measuredAt: input.measuredAt, updatedAt: nowUtc() })
    .where(eq(measurements.id, id))
    .returning();
  if (!row) throw new Error("Measurement not found");
  return row;
}

export async function deleteMeasurement(id: string): Promise<void> {
  await db.delete(measurements).where(eq(measurements.id, id));
}
