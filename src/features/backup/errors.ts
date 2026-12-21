/** The picked file can't be restored. The message is shown to the user as-is. */
export class BackupFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BackupFormatError";
  }
}

/**
 * A restore failed after it had started replacing the database, and putting
 * the previous data back failed too. The only case where a failed restore
 * may have changed what's on the device.
 */
export class RestoreRollbackError extends Error {
  constructor(cause: unknown) {
    super(
      "Restore failed, and some data on this device may be missing. Try restoring again.",
      {
        cause,
      },
    );
    this.name = "RestoreRollbackError";
  }
}

export const NOT_A_BACKUP_MESSAGE = "That file isn't a Rep Report backup.";
export const DAMAGED_BACKUP_MESSAGE =
  "This backup is damaged and can't be restored.";

/** The toast description for a failed restore. */
export function restoreErrorDescription(error: unknown): string {
  if (
    error instanceof BackupFormatError ||
    error instanceof RestoreRollbackError
  ) {
    return error.message;
  }
  // Every other failure happens before the data is touched, or is rolled back.
  return "Nothing on this device was changed.";
}
