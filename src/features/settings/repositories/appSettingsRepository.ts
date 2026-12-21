import { eq } from "drizzle-orm";

import { db } from "@/db/client";
import { appSettings, type AppSettings, SINGLETON_ID } from "@/db/schema";
import { nowUtc } from "@/db/utils";

export type AppSettingsPatch = Partial<
  Pick<
    AppSettings,
    | "weightUnit"
    | "distanceUnit"
    | "heightUnit"
    | "restTimerEnabled"
    | "restTimerDefaultSeconds"
  >
>;

export async function getAppSettings(): Promise<AppSettings | null> {
  const [row] = await db
    .select()
    .from(appSettings)
    .where(eq(appSettings.id, SINGLETON_ID))
    .limit(1);
  return row ?? null;
}

/** Fields left `undefined` keep their value. */
export async function updateAppSettings(
  input: AppSettingsPatch,
): Promise<AppSettings | null> {
  const [row] = await db
    .update(appSettings)
    .set({ ...input, updatedAt: nowUtc() })
    .where(eq(appSettings.id, SINGLETON_ID))
    .returning();
  return row ?? null;
}
