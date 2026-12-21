import * as client from "@/db/client";
import { measurements } from "@/db/schema";
import {
  getLatestMeasurements,
  listMeasurements,
} from "@/features/measurements/repositories/measurementRepository";
import type { SupportedMeasurementType } from "@/features/measurements/types";

import type { TestDrizzle } from "../../helpers/expoDrizzle";

// The repository runs unchanged on node:sqlite with the real migrations.
jest.mock("@/db/client", () =>
  jest
    .requireActual<
      typeof import("../../helpers/expoDrizzle")
    >("../../helpers/expoDrizzle")
    .createTestDrizzle(),
);

const { db, executor, statementCount } = client as unknown as TestDrizzle;

beforeEach(() => {
  executor.exec("DELETE FROM measurements;");
});

function seed(
  id: string,
  measurementType: SupportedMeasurementType,
  value: number,
  measuredAt: string,
  createdAt = measuredAt,
): void {
  db.insert(measurements)
    .values({
      id,
      measurementType,
      value,
      measuredAt,
      createdAt,
      updatedAt: createdAt,
    })
    .run();
}

describe("getLatestMeasurements", () => {
  test("is empty with no measurements", async () => {
    expect(await getLatestMeasurements()).toEqual({});
  });

  test("returns the latest entry of every logged type in one statement", async () => {
    seed("w1", "weight", 80, "2026-01-01T08:00:00.000Z");
    seed("w2", "weight", 79, "2026-01-03T08:00:00.000Z");
    // Logged later, but measured earlier: measured_at decides.
    seed(
      "w3",
      "weight",
      81,
      "2026-01-02T08:00:00.000Z",
      "2026-01-05T08:00:00.000Z",
    );
    seed("h1", "height", 180, "2025-06-01T08:00:00.000Z");
    seed("c1", "chest", 100, "2026-01-01T08:00:00.000Z");
    seed("c2", "chest", 101, "2026-02-01T08:00:00.000Z");

    const before = statementCount();
    const latest = await getLatestMeasurements();
    expect(statementCount() - before).toBe(1);

    expect(Object.keys(latest).sort()).toEqual(["chest", "height", "weight"]);
    expect(latest.weight).toEqual({
      id: "w2",
      measurementType: "weight",
      value: 79,
      measuredAt: "2026-01-03T08:00:00.000Z",
      notes: null,
      createdAt: "2026-01-03T08:00:00.000Z",
      updatedAt: "2026-01-03T08:00:00.000Z",
    });
    expect(latest.height?.id).toBe("h1");
    expect(latest.chest?.id).toBe("c2");
    expect(latest.waist).toBeUndefined();
  });

  test("breaks a tie on measured_at by the entry written last, then id", async () => {
    const at = "2026-01-01T08:00:00.000Z";
    seed("b", "waist", 80, at, "2026-01-01T09:00:00.000Z");
    seed("a", "waist", 81, at, "2026-01-01T10:00:00.000Z");
    seed("y", "hips", 90, at, at);
    seed("z", "hips", 91, at, at);

    const latest = await getLatestMeasurements();
    expect(latest.waist?.id).toBe("a");
    expect(latest.hips?.id).toBe("z");
  });

  test("agrees with the last entry of each type's history", async () => {
    const at = "2026-01-01T08:00:00.000Z";
    seed("b", "weight", 80, at, "2026-01-01T09:00:00.000Z");
    seed("a", "weight", 81, at, "2026-01-01T10:00:00.000Z");
    seed("c", "weight", 82, "2025-12-31T08:00:00.000Z");

    const history = await listMeasurements("weight");
    expect(history.map((entry) => entry.id)).toEqual(["c", "b", "a"]);
    expect((await getLatestMeasurements()).weight).toEqual(history.at(-1));
  });
});
