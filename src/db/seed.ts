import { db, type Database } from "@/db/client";
import { appSettings } from "@/db/schema";
import { nowUtc } from "@/db/utils";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Adds the default settings row when there is none. Every column but the
 * timestamps takes its schema default (the id included: the table holds one
 * row). Synchronous, so it can run inside a transaction or on another
 * connection, such as a backup being validated.
 */
export function insertDefaultAppSettings(
  target: Database | Transaction = db,
): void {
  const timestamp = nowUtc();
  target
    .insert(appSettings)
    .values({ createdAt: timestamp, updatedAt: timestamp })
    .onConflictDoNothing()
    .run();
}
