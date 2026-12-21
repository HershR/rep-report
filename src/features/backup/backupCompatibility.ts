/**
 * Pure decisions about an untrusted backup file: what kind of file it is, and
 * whether this build can restore it. No Expo imports, so tests can call these
 * directly.
 */

export type BackupFileKind = "sqlite" | "legacy-json" | "unknown";

/** Every SQLite 3 database file starts with these 16 bytes. */
const SQLITE_HEADER = "SQLite format 3\u0000";

/** Bytes to read from the start of a file before calling `detectBackupKind`. */
export const BACKUP_HEADER_BYTES = SQLITE_HEADER.length;

const UTF8_BOM = [0xef, 0xbb, 0xbf];
const JSON_WHITESPACE = new Set([0x20, 0x09, 0x0a, 0x0d]);
const OPEN_BRACE = 0x7b;

/**
 * Sniffs the first bytes of a file. Current backups are SQLite databases;
 * v1 backups were JSON objects, which can still be restored.
 */
export function detectBackupKind(header: Uint8Array): BackupFileKind {
  if (
    header.length >= SQLITE_HEADER.length &&
    [...SQLITE_HEADER].every(
      (char, index) => header[index] === char.charCodeAt(0),
    )
  ) {
    return "sqlite";
  }

  let index = UTF8_BOM.every((byte, offset) => header[offset] === byte)
    ? UTF8_BOM.length
    : 0;
  while (index < header.length && JSON_WHITESPACE.has(header[index]))
    index += 1;
  return header[index] === OPEN_BRACE ? "legacy-json" : "unknown";
}

export type BackupVersionAssessment =
  /** Restorable; `needsMigration` when it predates this build's schema. */
  | { status: "compatible"; needsMigration: boolean }
  /** Made by a newer build: its schema may hold data this one can't read. */
  | { status: "newer" }
  /** No migration history this app recognises: not a Rep Report backup. */
  | { status: "unknown" };

/**
 * Decides whether a backup whose newest applied migration is
 * `lastAppliedMillis` (drizzle's `created_at`, the journal's `when`) can be
 * restored by a build that ships the migrations in `knownMillis`, the newest
 * being `latestMillis`.
 */
export function assessBackupVersion(
  lastAppliedMillis: number | null,
  knownMillis: readonly number[],
  latestMillis: number,
): BackupVersionAssessment {
  if (lastAppliedMillis === null || !Number.isFinite(lastAppliedMillis)) {
    return { status: "unknown" };
  }
  if (lastAppliedMillis > latestMillis) return { status: "newer" };
  if (!knownMillis.includes(lastAppliedMillis)) return { status: "unknown" };
  return {
    status: "compatible",
    needsMigration: lastAppliedMillis < latestMillis,
  };
}
