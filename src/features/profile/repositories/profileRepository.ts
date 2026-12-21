import { eq } from "drizzle-orm";

import { db } from "@/db/client";
import { profile, type Profile, SINGLETON_ID } from "@/db/schema";
import { nowUtc } from "@/db/utils";

export async function getProfile(): Promise<Profile | null> {
  const [row] = await db
    .select()
    .from(profile)
    .where(eq(profile.id, SINGLETON_ID))
    .limit(1);
  return row ?? null;
}

/** Creates the profile, or updates the one there is. */
export async function upsertProfile(input: {
  displayName: string;
  dateOfBirth?: string | null;
}): Promise<Profile> {
  const timestamp = nowUtc();
  const values = {
    displayName: input.displayName.trim(),
    dateOfBirth: input.dateOfBirth ?? null,
  };
  const [row] = await db
    .insert(profile)
    .values({ ...values, createdAt: timestamp, updatedAt: timestamp })
    .onConflictDoUpdate({
      target: profile.id,
      set: { ...values, updatedAt: timestamp },
    })
    .returning();
  if (!row) throw new Error("Failed to save the profile");
  return row;
}
