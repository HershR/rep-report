import { Directory, File, Paths } from "expo-file-system";

import { createUuid } from "@/db/utils";
import { BACKUP_HEADER_BYTES } from "@/features/backup/backupCompatibility";

/**
 * Temporary files for backup, restore and CSV export. Each operation gets its
 * own folder under one root in the cache directory and removes it when done.
 *
 * A shared file is the exception: on Android the receiving app can read it
 * after the share sheet has already closed, so it can't be deleted then. The
 * next operation sweeps the whole root instead, so at most one stays behind.
 */
const workRoot = () => new Directory(Paths.cache, "backup-work");

/** Deletes a file or folder, ignoring failures: cleanup must never mask the outcome. */
export function removeQuietly(entry: {
  readonly exists: boolean;
  delete(): void;
}): void {
  try {
    if (entry.exists) entry.delete();
  } catch {
    // Left for the next sweep, or for the OS to purge with the rest of the cache.
  }
}

/** Sweeps what earlier operations left behind and returns a fresh, empty folder. */
export function createWorkDirectory(): Directory {
  removeQuietly(workRoot());
  const directory = new Directory(workRoot(), createUuid());
  directory.create({ intermediates: true });
  return directory;
}

/** The first bytes of a file, for `detectBackupKind`. */
export function readBackupHeader(file: File): Uint8Array {
  const handle = file.open();
  try {
    return handle.readBytes(BACKUP_HEADER_BYTES);
  } finally {
    handle.close();
  }
}
