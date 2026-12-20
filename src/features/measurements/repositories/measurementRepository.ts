import { asc, desc, eq } from "drizzle-orm";

import { db } from "@/db/client";
import { createUuid, nowUtc } from "@/db/utils";
import { measurements, type Measurement } from "@/db/schema";
import {
  isSupportedMeasurementType as isSupportedType,
  SUPPORTED_MEASUREMENT_TYPES,
  type SupportedMeasurementType,
} from "@/features/measurements/types";
import { toMetricHeight, toMetricWeight } from "@/lib/units";

export type { SupportedMeasurementType };
export { SUPPORTED_MEASUREMENT_TYPES };

/**
 * Measurements are stored canonically like every other quantity: body weight
 * in kg, every length in cm. The `unit` column records which, and is set here
 * rather than by callers.
 */
function canonicalUnitFor(type: SupportedMeasurementType): "kg" | "cm" {
  return type === "weight" ? "kg" : "cm";
}

/**
 * Every row leaves the repository canonical, so no screen ever has to look at
 * `unit`. Migration 0003 converted legacy display-unit rows; this is the guard
 * that keeps a stray one from reaching the UI unconverted.
 */
function toCanonical(row: Measurement): Measurement {
  if (row.unit === "lb")
    return { ...row, value: toMetricWeight(row.value, "lb"), unit: "kg" };
  if (row.unit === "in")
    return { ...row, value: toMetricHeight(row.value, "in"), unit: "cm" };
  return row;
}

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

  const id = createUuid();
  const timestamp = nowUtc();

  await db.insert(measurements).values({
    id,
    measurementType: input.measurementType,
    value: input.value,
    unit: canonicalUnitFor(input.measurementType),
    measuredAt: input.measuredAt ?? timestamp,
    notes: input.notes ?? null,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  const created = await getMeasurementById(id);
  if (!created) throw new Error("Failed create measurement");
  return created;
}

export async function getMeasurementById(
  id: string,
): Promise<Measurement | null> {
  const [row] = await db
    .select()
    .from(measurements)
    .where(eq(measurements.id, id))
    .limit(1);
  return row ? toCanonical(row) : null;
}

export async function listMeasurements(
  measurementType?: string,
): Promise<Measurement[]> {
  const type = measurementType ?? "weight";
  if (!isSupportedType(type)) {
    return [];
  }

  const rows = await db
    .select()
    .from(measurements)
    .where(eq(measurements.measurementType, type))
    .orderBy(asc(measurements.measuredAt));
  return rows.map(toCanonical);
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
  return row ? toCanonical(row) : null;
}

/**
 * Corrects an entry. `value` is canonical (kg for weight, cm otherwise); the
 * row's unit is rewritten to match, so a legacy display-unit row comes out
 * canonical too.
 */
export async function updateMeasurement(
  id: string,
  input: { value: number; measuredAt?: string },
): Promise<Measurement> {
  assertPositiveValue(input.value);
  const existing = await getMeasurementById(id);
  if (!existing) throw new Error("Measurement not found");
  if (!isSupportedType(existing.measurementType)) {
    throw new Error("Unsupported measurement type");
  }

  await db
    .update(measurements)
    .set({
      value: input.value,
      unit: canonicalUnitFor(existing.measurementType),
      measuredAt: input.measuredAt ?? existing.measuredAt,
      updatedAt: nowUtc(),
    })
    .where(eq(measurements.id, id));

  const updated = await getMeasurementById(id);
  if (!updated) throw new Error("Failed to update measurement");
  return updated;
}

export async function deleteMeasurement(id: string): Promise<void> {
  await db.delete(measurements).where(eq(measurements.id, id));
}
