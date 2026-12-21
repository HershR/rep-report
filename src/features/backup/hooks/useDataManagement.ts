import { useMutation, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import * as DocumentPicker from "expo-document-picker";
import { Directory, File } from "expo-file-system";
import * as Sharing from "expo-sharing";

import { detectBackupKind } from "@/features/backup/backupCompatibility";
import {
  createWorkDirectory,
  readBackupHeader,
  removeQuietly,
} from "@/features/backup/backupFiles";
import {
  BackupFormatError,
  NOT_A_BACKUP_MESSAGE,
} from "@/features/backup/errors";
import {
  deleteAllData,
  restoreDatabaseFile,
  snapshotDatabase,
} from "@/features/backup/repositories/backupRepository";
import { restoreLegacyBackup } from "@/features/backup/repositories/legacyBackupRepository";
import { getWorkoutLogEntries } from "@/features/backup/repositories/workoutLogRepository";
import { buildWorkoutLogCsv } from "@/features/backup/workoutLogCsv";
import { useAppSettings } from "@/features/settings/hooks/useAppSettings";
import { settingsKeys } from "@/features/settings/queryKeys";
import { skipRest } from "@/features/workouts/restTimer/restTimerStore";

export type ExportDestination = "device" | "share";
export type ExportOutcome =
  | { status: "saved"; fileName: string }
  | { status: "shared" }
  | { status: "cancelled" };
export type CsvExportOutcome = { status: "shared" } | { status: "empty" };
export type RestoreOutcome = "restored" | "cancelled";

const timestamp = () => format(new Date(), "yyyy-MM-dd-HHmmss");
const backupFileName = () => `rep-report-backup-${timestamp()}.db`;
const workoutLogFileName = () => `rep-report-workouts-${timestamp()}.csv`;

/**
 * A backup is a SQLite database file. `.db` has no registered MIME type on
 * Android, and the storage access framework appends an extension to a name
 * that doesn't match the type it's given - octet-stream keeps the name as is.
 */
const BACKUP_MIME_TYPE = "application/octet-stream";
const BACKUP_UTI = "public.database";

async function assertSharingAvailable(): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error("Sharing isn't available on this device.");
  }
}

// iOS rejects with ERR_FILE_PICKING_CANCELLED, Android with ERR_PICKER_CANCELLED.
function isPickerCancelled(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" && code.endsWith("_CANCELLED");
}

type PickedDirectory = Awaited<ReturnType<typeof Directory.pickDirectoryAsync>>;

/** Writes a snapshot of the database into a folder the user picked. */
async function saveBackupTo(
  directory: PickedDirectory,
  fileName: string,
): Promise<void> {
  const workDirectory = createWorkDirectory();
  try {
    const snapshot = snapshotDatabase(workDirectory, fileName);
    const target = directory.createFile(fileName, BACKUP_MIME_TYPE);
    try {
      target.write(await snapshot.bytes());
    } catch (error) {
      // Don't leave a half-written backup where it looks like a good one.
      removeQuietly(target);
      throw error;
    }
  } finally {
    removeQuietly(workDirectory);
  }
}

/** Restores the backup in `picked`, whichever format it is. */
async function restoreFrom(picked: File): Promise<void> {
  const workDirectory = createWorkDirectory();
  try {
    const kind = detectBackupKind(readBackupHeader(picked));
    if (kind === "sqlite") {
      // A private copy: validating and migrating it writes to the file.
      const source = new File(workDirectory, "restore-source.db");
      picked.copy(source);
      restoreDatabaseFile(source, workDirectory);
    } else if (kind === "legacy-json") {
      restoreLegacyBackup(await picked.text(), workDirectory);
    } else {
      throw new BackupFormatError(NOT_A_BACKUP_MESSAGE);
    }
  } finally {
    removeQuietly(workDirectory);
  }
}

/** Export, restore and wipe the whole local database. */
export function useDataManagement() {
  const queryClient = useQueryClient();
  const { weightUnit, distanceUnit } = useAppSettings();

  // After a restore or wipe, every cached answer describes data that is gone,
  // and a running rest timer belongs to a workout that no longer exists.
  // resetQueries drops the cache and refetches whatever is on screen.
  // Settings are refetched in place instead: reset, every screen would read
  // the fallback units until the refetch landed.
  const afterDataReplaced = async () => {
    skipRest();
    const settingsKey = settingsKeys.appSettings();
    await queryClient.refetchQueries({ queryKey: settingsKey });
    await queryClient.resetQueries({
      predicate: (query) => query.queryKey[0] !== settingsKey[0],
    });
  };

  const exportMutation = useMutation({
    meta: { handlesErrors: true },
    mutationFn: async (
      destination: ExportDestination,
    ): Promise<ExportOutcome> => {
      const fileName = backupFileName();

      if (destination === "device") {
        // The system folder picker: Files on iOS, the storage access
        // framework on Android (Downloads, Documents, an SD card...).
        const directory = await Directory.pickDirectoryAsync().catch(
          (error: unknown) => {
            if (isPickerCancelled(error)) return null;
            throw error;
          },
        );
        if (!directory) return { status: "cancelled" };
        await saveBackupTo(directory, fileName);
        return { status: "saved", fileName };
      }

      await assertSharingAvailable();
      // Not deleted after sharing: see backupFiles.ts.
      const snapshot = snapshotDatabase(createWorkDirectory(), fileName);
      await Sharing.shareAsync(snapshot.uri, {
        mimeType: BACKUP_MIME_TYPE,
        UTI: BACKUP_UTI,
        dialogTitle: "Share your Rep Report backup",
      });
      return { status: "shared" };
    },
  });

  // A spreadsheet-friendly log of finished workouts. One-way: it can't be
  // restored, the database backup is the only restorable format.
  const csvMutation = useMutation({
    meta: { handlesErrors: true },
    mutationFn: async (): Promise<CsvExportOutcome> => {
      const entries = await getWorkoutLogEntries();
      if (entries.length === 0) return { status: "empty" };
      await assertSharingAvailable();
      const file = new File(createWorkDirectory(), workoutLogFileName());
      file.create();
      file.write(buildWorkoutLogCsv(entries, { weightUnit, distanceUnit }));
      await Sharing.shareAsync(file.uri, {
        mimeType: "text/csv",
        UTI: "public.comma-separated-values-text",
        dialogTitle: "Export your workouts",
      });
      return { status: "shared" };
    },
  });

  const restoreMutation = useMutation({
    meta: { handlesErrors: true },
    mutationFn: async (): Promise<RestoreOutcome> => {
      // Any file type: `.db` has no registered MIME type on Android, and
      // saved backups often come back as octet-stream. The header is sniffed
      // instead, and anything that isn't a backup is rejected.
      const result = await DocumentPicker.getDocumentAsync({
        type: "*/*",
        copyToCacheDirectory: true,
      });
      if (result.canceled) return "cancelled";
      // The picker's own copy in the cache: remove it whatever happens.
      const picked = new File(result.assets[0].uri);
      // `.finally` rather than try/finally, which the React Compiler can't
      // lower inside a hook (it would skip compiling useDataManagement).
      await restoreFrom(picked).finally(() => removeQuietly(picked));
      return "restored";
    },
    onSuccess: async (outcome) => {
      if (outcome === "restored") await afterDataReplaced();
    },
  });

  const deleteMutation = useMutation({
    meta: { handlesErrors: true },
    mutationFn: async () => deleteAllData(),
    onSuccess: afterDataReplaced,
  });

  return {
    exportData: exportMutation.mutateAsync,
    exportWorkoutsCsv: csvMutation.mutateAsync,
    restoreData: restoreMutation.mutateAsync,
    deleteAllData: deleteMutation.mutateAsync,
    isBusy:
      exportMutation.isPending ||
      csvMutation.isPending ||
      restoreMutation.isPending ||
      deleteMutation.isPending,
  };
}
