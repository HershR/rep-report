import * as client from "@/db/client";
import { appSettings, DEFAULT_APP_SETTINGS, SINGLETON_ID } from "@/db/schema";
import { insertDefaultAppSettings } from "@/db/seed";

import type { TestDrizzle } from "../helpers/expoDrizzle";

jest.mock("@/db/client", () =>
  jest
    .requireActual<
      typeof import("../helpers/expoDrizzle")
    >("../helpers/expoDrizzle")
    .createTestDrizzle(),
);

const { db, executor } = client as unknown as TestDrizzle;

beforeEach(() => {
  executor.exec("DELETE FROM app_settings;");
});

describe("insertDefaultAppSettings", () => {
  test("seeds the row screens fall back to before settings load", () => {
    insertDefaultAppSettings();

    const rows = db.select().from(appSettings).all();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: SINGLETON_ID,
      ...DEFAULT_APP_SETTINGS,
    });
  });

  test("leaves an existing row alone", () => {
    insertDefaultAppSettings();
    executor.exec("UPDATE app_settings SET weight_unit = 'kg';");

    insertDefaultAppSettings();

    expect(db.select().from(appSettings).all()).toEqual([
      expect.objectContaining({ weightUnit: "kg" }),
    ]);
  });
});
