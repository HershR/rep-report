import { sqlite } from "@/db/client";
import { createExpoExecutor } from "@/db/expoExecutor";
import { readMigrations, runMigrations } from "@/db/migrate";
import migrations from "@/db/migrations/migrations.js";
import { insertDefaultAppSettings } from "@/db/seed";

const expoExecutor = createExpoExecutor(sqlite);

export const APP_MIGRATIONS = readMigrations(migrations);

/** `created_at` (journal `when`) of the newest migration this build ships. */
export const LATEST_MIGRATION_MILLIS =
  APP_MIGRATIONS[APP_MIGRATIONS.length - 1].folderMillis;

/**
 * Brings the open database up to this build's schema, foreign-key safe, and
 * leaves `foreign_keys` ON. Synchronous, so nothing can interleave with it. Not
 * memoized: a restore swaps the database contents and calls it again.
 */
export function runAppMigrations(): string[] {
  return runMigrations(expoExecutor, APP_MIGRATIONS);
}

let initPromise: Promise<void> | null = null;

/**
 * Runs migrations and seeds default settings, once. Concurrent callers share
 * the in-flight promise so migrations never run twice at the same time. A
 * failure is not cached: the next call tries again, which is what lets the
 * launch screen offer "Try again".
 */
export function initializeDatabase(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      runAppMigrations();
      insertDefaultAppSettings();
    })().catch((error: unknown) => {
      initPromise = null;
      throw error;
    });
  }
  return initPromise;
}
