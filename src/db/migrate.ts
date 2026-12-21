/**
 * The app's migration runner. It replaces drizzle's `migrate()`, which runs every
 * pending migration inside one `BEGIN … COMMIT` while `foreign_keys` is ON.
 * SQLite ignores `PRAGMA foreign_keys` inside a transaction, so the
 * `PRAGMA foreign_keys=OFF` that drizzle-kit emits around a table rebuild does
 * nothing there. The rebuild's `DROP TABLE` then runs an implicit `DELETE FROM`
 * that cascades into child tables. Rebuilding `workout_sessions`, for example,
 * would delete every exercise and set. Here the pragma is switched off before
 * the transaction opens, and `foreign_key_check` runs before COMMIT, so a
 * migration that leaves new dangling rows rolls back instead of landing.
 *
 * Bookkeeping matches drizzle's (same `__drizzle_migrations` table, `created_at`
 * = the journal's `when`), so databases migrated by either runner agree.
 *
 * Pure: no Expo imports, so tests can drive it with any synchronous SQLite.
 */

export type MigrationJournal = {
  entries: { idx: number; when: number; tag: string; breakpoints: boolean }[];
};

export type MigrationBundle = {
  journal: MigrationJournal;
  migrations: Record<string, string>;
};

export type Migration = {
  tag: string;
  /** The journal's `when`: drizzle stores it as `created_at`. */
  folderMillis: number;
  statements: string[];
};

/** The synchronous subset of a SQLite connection the runner needs. */
export type SqlExecutor = {
  /** Runs one or more statements with no bound parameters. */
  exec(sql: string): void;
  /** Runs one statement and returns its rows as objects. */
  all<T>(sql: string, params?: (string | number | null)[]): T[];
  /** Runs one statement with bound parameters. */
  run(sql: string, params?: (string | number | null)[]): void;
};

export class MigrationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MigrationError";
  }
}

export const MIGRATIONS_TABLE = "__drizzle_migrations";

/** Same shape as drizzle's expo migrator's `readMigrationFiles`. */
export function readMigrations({
  journal,
  migrations,
}: MigrationBundle): Migration[] {
  return journal.entries.map((entry) => {
    const sql = migrations[`m${entry.idx.toString().padStart(4, "0")}`];
    if (sql === undefined)
      throw new MigrationError(`Missing migration: ${entry.tag}`);
    return {
      tag: entry.tag,
      folderMillis: entry.when,
      statements: sql
        .split("--> statement-breakpoint")
        .filter((statement) => statement.trim().length > 0),
    };
  });
}

/** `created_at` of the newest applied migration, or null on a fresh database. */
export function getLastAppliedMigrationMillis(
  executor: SqlExecutor,
): number | null {
  const table = executor.all<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?",
    [MIGRATIONS_TABLE],
  );
  if (table.length === 0) return null;
  const [row] = executor.all<{ created_at: number | string | null }>(
    `SELECT created_at FROM "${MIGRATIONS_TABLE}" ORDER BY created_at DESC LIMIT 1`,
  );
  return row?.created_at === null || row?.created_at === undefined
    ? null
    : Number(row.created_at);
}

/** Broken references per "child → parent" pair, from `PRAGMA foreign_key_check`. */
function countViolations(executor: SqlExecutor): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of executor.all<{ table: string; parent: string }>(
    "PRAGMA foreign_key_check",
  )) {
    const key = `${row.table} → ${row.parent}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/** The pairs with more broken references after than before. */
function newViolations(
  before: Map<string, number>,
  after: Map<string, number>,
): string[] {
  return [...after.entries()]
    .filter(([key, count]) => count > (before.get(key) ?? 0))
    .map(([key]) => key);
}

/**
 * Applies every migration newer than the last one recorded, in one transaction
 * with foreign keys off. Leaves `foreign_keys` ON when it returns or throws.
 * Returns the tags it applied.
 */
export function runMigrations(
  executor: SqlExecutor,
  migrations: Migration[],
): string[] {
  executor.exec(
    `CREATE TABLE IF NOT EXISTS "${MIGRATIONS_TABLE}" (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at numeric)`,
  );
  const lastApplied = getLastAppliedMigrationMillis(executor);
  const pending = migrations.filter(
    (migration) => lastApplied === null || lastApplied < migration.folderMillis,
  );
  if (pending.length === 0) {
    executor.exec("PRAGMA foreign_keys = ON");
    return [];
  }

  // Must happen outside the transaction: inside one this pragma is a no-op.
  executor.exec("PRAGMA foreign_keys = OFF");
  try {
    executor.exec("BEGIN");
    try {
      // Only violations a migration introduces fail it. A dangling row already
      // in the database (however it got there) must not block every future
      // migration - and with it, app start-up.
      const before = countViolations(executor);
      for (const migration of pending) {
        for (const statement of migration.statements) executor.exec(statement);
        executor.run(
          `INSERT INTO "${MIGRATIONS_TABLE}" ("hash", "created_at") VALUES (?, ?)`,
          ["", migration.folderMillis],
        );
      }
      const introduced = newViolations(before, countViolations(executor));
      if (introduced.length > 0) {
        throw new MigrationError(
          `Migration left rows with broken references (${introduced.join(", ")})`,
        );
      }
      executor.exec("COMMIT");
    } catch (error) {
      executor.exec("ROLLBACK");
      throw error;
    }
  } finally {
    executor.exec("PRAGMA foreign_keys = ON");
  }
  return pending.map((migration) => migration.tag);
}
