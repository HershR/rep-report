import type { DistanceUnit, HeightUnit, WeightUnit } from "@/db/schema";

/** The one unit choice Settings offers: every unit switches together. */
export type UnitSystem = "metric" | "imperial";

export type UnitSettings = {
  weightUnit: WeightUnit;
  heightUnit: HeightUnit;
  distanceUnit: DistanceUnit;
};

/** The units a system stands for, as written to settings. */
export function unitsForSystem(system: UnitSystem): UnitSettings {
  return system === "metric"
    ? { weightUnit: "kg", heightUnit: "cm", distanceUnit: "km" }
    : { weightUnit: "lb", heightUnit: "in", distanceUnit: "mi" };
}

/** Which system the stored units belong to; height decides, as it always has. */
export function unitSystemOf(heightUnit: HeightUnit): UnitSystem {
  return heightUnit === "in" ? "imperial" : "metric";
}
