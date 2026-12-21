import { getTableName } from "drizzle-orm";
import { drizzle } from "drizzle-orm/expo-sqlite";
import { File, type Directory } from "expo-file-system";
import { backupDatabaseSync, openDatabaseSync, type SQLiteDatabase } from "expo-sqlite";

import { db, sqlite, type Database } from "@/db/client";
import { APP_MIGRATIONS, LATEST_MIGRATION_MILLIS, runAppMigrations } from "@/db/init";
import { createExpoExecutor } from "@/db/expoExecutor";
import { getLastAppliedMigrationMillis, MIGRATIONS_TABLE, runMigrations } from "@/db/migrate";
import * as schema from "@/db/schema";
import {
  appSettings,
  exercises,
  measurements,
  profile,
  workoutSessionExercises,
  workoutSessions,
  workoutSets,
  workoutTemplateExercises,
  workoutTemplateSets,
  workoutTemplates,
} from "@/db/schema";
import { createUuid, nowUtc } from "@/db/utils";
import { assessBackupVersion } from "@/features/backup/backupCompatibility";
import {
  BackupFormatError,
  DAMAGED_BACKUP_MESSAGE,
  NOT_A_BACKUP_MESSAGE,
  RestoreRollbackError,
} from "@/features/backup/errors";

/**
 * Whole-database backup for an offline-only app: everything a user has lives
 * in one SQLite file, so a reinstall without a backup loses it all.
 *
 * A backup is a copy of that file, made with SQLite's online backup API, so it
 * is a consistent snapshot and carries its own migration history. Restoring
 * migrates an older backup forward to this build's schema; only a backup made
 * by a newer build is refused.
 *
 * Everything here is synchronous: nothing else can touch the database while a
 * snapshot is taken or the live database is being replaced.
 */

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Every table the app owns. A restored database must have all of them. */
const APP_TABLE_NAMES = [
  exercises,
  workoutTemplates,
  workoutTemplateExercises,
  workoutTemplateSets,
  workoutSessions,
  workoutSessionExercises,
  workoutSets,
  profile,
  measurements,
  appSettings,
].map((table) => getTableName(table));

const SAFETY_SNAPSHOT_NAME = "before-restore.db";

function closeQuietly(database: SQLiteDatabase | null): void {
  try {
    database?.closeSync();
  } catch {
    // Already closed, or the work folder is about to be deleted anyway.
  }
}

/**
 * Copies `source` over `dest` in a single backup step. Within one step SQLite
 * writes the destination inside its own write transaction, so a step that
 * fails part-way leaves the destination as it was.
 */
function copyDatabase(source: SQLiteDatabase, dest: SQLiteDatabase): void {
  backupDatabaseSync({ sourceDatabase: source, destDatabase: dest });
}

/**
 * Snapshots the live database into a new file `fileName` in `directory`.
 * Rollback journal mode, so the one file is the whole backup.
 */
export function snapshotDatabase(directory: Directory, fileName: string): File {
  const snapshot = openDatabaseSync(fileName, { useNewConnection: true }, directory.uri);
  try {
    copyDatabase(sqlite, snapshot);
    snapshot.execSync("PRAGMA journal_mode = DELETE");
  } finally {
    closeQuietly(snapshot);
  }
  return new File(directory, fileName);
}

/** Children before parents, so `restrict` foreign keys never fire. */
export function deleteEverything(tx: Transaction): void {
  tx.delete(workoutSets).run();
  tx.delete(workoutSessionExercises).run();
  tx.delete(workoutSessions).run();
  tx.delete(workoutTemplateSets).run();
  tx.delete(workoutTemplateExercises).run();
  tx.delete(workoutTemplates).run();
  tx.delete(exercises).run();
  tx.delete(measurements).run();
  tx.delete(profile).run();
  tx.delete(appSettings).run();
}

/**
 * Adds the default settings row when there is none. Synchronous, so it can
 * run inside a transaction. Every column but the id and timestamps takes its
 * schema default, which is the same set `seedDefaultAppSettings` writes.
 */
export function insertDefaultSettingsIfMissing(target: Database | Transaction): void {
  const existing = target.select({ id: appSettings.id }).from(appSettings).limit(1).get();
  if (existing) return;
  const timestamp = nowUtc();
  target
    .insert(appSettings)
    .values({ id: createUuid(), createdAt: timestamp, updatedAt: timestamp })
    .run();
}

function countRows(database: SQLiteDatabase, table: string): number {
  return database.getFirstSync<{ count: number }>(`SELECT count(*) AS count FROM "${table}"`)
    ?.count ?? -1;
}

/**
 * Checks an opened backup and brings it up to this build's schema, in place.
 * It is a private copy, so migrating it touches nothing the user has.
 * Throws `BackupFormatError` for anything that can't be restored.
 */
function prepareBackup(backup: SQLiteDatabase): void {
  const executor = createExpoExecutor(backup);

  let lastApplied: number | null;
  let foreignObjects: number;
  try {
    const [integrity] = backup.getAllSync<{ integrity_check: string }>("PRAGMA integrity_check");
    if (integrity?.integrity_check !== "ok") throw new BackupFormatError(DAMAGED_BACKUP_MESSAGE);
    if (backup.getAllSync("PRAGMA foreign_key_check").length > 0) {
      throw new BackupFormatError(DAMAGED_BACKUP_MESSAGE);
    }
    // A single self-contained file from here on, whatever mode it was saved in.
    backup.execSync("PRAGMA journal_mode = DELETE");
    lastApplied = getLastAppliedMigrationMillis(executor);
    foreignObjects =
      backup.getFirstSync<{ count: number }>(
        "SELECT count(*) AS count FROM sqlite_master WHERE type IN ('trigger', 'view')",
      )?.count ?? 0;
  } catch (error) {
    // SQLite throws "file is not a database" and the like for a broken file.
    if (error instanceof BackupFormatError) throw error;
    throw new BackupFormatError(DAMAGED_BACKUP_MESSAGE);
  }

  const version = assessBackupVersion(
    lastApplied,
    APP_MIGRATIONS.map((migration) => migration.folderMillis),
    LATEST_MIGRATION_MILLIS,
  );
  if (version.status === "newer") {
    throw new BackupFormatError(
      "This backup was made by a newer version of Rep Report. Update the app, then restore it.",
    );
  }
  // The app's schema has no triggers or views; one in the file would come
  // along into the live database and run on the app's own writes.
  if (version.status === "unknown" || foreignObjects > 0) {
    throw new BackupFormatError(NOT_A_BACKUP_MESSAGE);
  }

  if (version.needsMigration) {
    try {
      runMigrations(executor, APP_MIGRATIONS);
    } catch {
      throw new BackupFormatError(
        "This backup couldn't be updated for this version of Rep Report.",
      );
    }
  }

  const tables = new Set(
    backup
      .getAllSync<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'")
      .map((row) => row.name),
  );
  if (!APP_TABLE_NAMES.every((name) => tables.has(name))) {
    throw new BackupFormatError(NOT_A_BACKUP_MESSAGE);
  }

  insertDefaultSettingsIfMissing(drizzle(backup, { schema }));
}

/**
 * A backup step that can't get its locks reports success without copying
 * anything, so confirm the live database now holds what the backup does.
 */
function assertCopied(source: SQLiteDatabase): void {
  for (const table of [MIGRATIONS_TABLE, ...APP_TABLE_NAMES]) {
    if (countRows(sqlite, table) !== countRows(source, table)) {
      throw new Error("The backup wasn't copied completely.");
    }
  }
}

/**
 * Replaces everything on the device with the SQLite backup `file`, a private
 * copy inside `workDirectory` (which also holds the safety snapshot).
 *
 * The backup is validated and migrated in its own file first, so a bad one is
 * rejected before the live database is touched. Then the live database is
 * snapshotted and overwritten; if that or anything after it fails, the
 * snapshot is copied back, so a failed restore changes nothing.
 */
export function restoreDatabaseFile(file: File, workDirectory: Directory): void {
  let backup: SQLiteDatabase | null = null;
  let safety: SQLiteDatabase | null = null;
  try {
    try {
      backup = openDatabaseSync(file.name, { useNewConnection: true }, file.parentDirectory.uri);
    } catch {
      throw new BackupFormatError(DAMAGED_BACKUP_MESSAGE);
    }
    prepareBackup(backup);

    safety = openDatabaseSync(SAFETY_SNAPSHOT_NAME, { useNewConnection: true }, workDirectory.uri);
    copyDatabase(sqlite, safety);

    try {
      copyDatabase(backup, sqlite);
      assertCopied(backup);
      // A no-op for the schema (the backup is already current); it also
      // leaves `foreign_keys` ON, as every other path into the app does.
      runAppMigrations();
    } catch (error) {
      try {
        copyDatabase(safety, sqlite);
        runAppMigrations();
      } catch (rollbackError) {
        throw new RestoreRollbackError(rollbackError);
      }
      throw error;
    }
  } finally {
    closeQuietly(backup);
    closeQuietly(safety);
  }
}

/** Wipes every table back to a fresh install's state, then reclaims the space. */
export function deleteAllData(): void {
  db.transaction((tx) => {
    deleteEverything(tx);
    insertDefaultSettingsIfMissing(tx);
  });
  try {
    // Deleted rows otherwise linger in free pages until overwritten.
    sqlite.execSync("VACUUM");
  } catch {
    // Only space is lost: SQLite refuses to VACUUM while another statement
    // is mid-flight, and the data is already gone either way.
  }
}
