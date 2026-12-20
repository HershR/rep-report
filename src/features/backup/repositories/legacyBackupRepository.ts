import { type Directory, File } from "expo-file-system";
import { openDatabaseSync } from "expo-sqlite";

import { createExpoExecutor } from "@/db/expoExecutor";
import { APP_MIGRATIONS } from "@/db/init";
import {
  parseLegacyBackup,
  writeLegacyBackup,
} from "@/features/backup/legacyBackup";
import { restoreDatabaseFile } from "@/features/backup/repositories/backupRepository";

const LEGACY_DATABASE_NAME = "legacy-backup.db";

/**
 * Restores a v1 JSON backup: its rows go into a database at their own schema
 * inside `workDirectory`, which is then restored like any SQLite backup -
 * validated, migrated forward, and copied over the live data with rollback.
 */
export function restoreLegacyBackup(
  text: string,
  workDirectory: Directory,
): void {
  const data = parseLegacyBackup(text);
  const database = openDatabaseSync(
    LEGACY_DATABASE_NAME,
    { useNewConnection: true },
    workDirectory.uri,
  );
  try {
    writeLegacyBackup(createExpoExecutor(database), data, APP_MIGRATIONS);
    database.execSync("PRAGMA journal_mode = DELETE");
  } finally {
    database.closeSync();
  }
  restoreDatabaseFile(
    new File(workDirectory, LEGACY_DATABASE_NAME),
    workDirectory,
  );
}
