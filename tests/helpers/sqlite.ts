/**
 * In-memory SQLite for tests, on Node's built-in `node:sqlite` (no native addon,
 * no wasm). Loaded through `process.getBuiltinModule` so it never goes through
 * jest's module resolver, which only knows the builtins listed in
 * `module.builtinModules` (prefix-only modules such as `node:sqlite` are missing
 * from that list on some Node versions).
 */
import type { DatabaseSync as DatabaseSyncInstance } from "node:sqlite";

import { readMigrations, type Migration, type SqlExecutor } from "@/db/migrate";
import migrationBundle from "@/db/migrations/migrations.js";

type SqlParams = (string | number | null)[];

const { DatabaseSync } = process.getBuiltinModule("node:sqlite");

export type TestDatabase = {
  db: DatabaseSyncInstance;
  executor: SqlExecutor;
  close: () => void;
};

/**
 * Opens a fresh in-memory database. Foreign keys start OFF, which is SQLite's
 * (and expo-sqlite's) default: the app no longer switches them on before
 * migrating, so tests start from the same state.
 */
export function createTestDatabase(): TestDatabase {
  const db = new DatabaseSync(":memory:", {
    enableForeignKeyConstraints: false,
  });
  const executor: SqlExecutor = {
    exec: (sql) => {
      db.exec(sql);
    },
    all: <T>(sql: string, params: SqlParams = []) =>
      db.prepare(sql).all(...params) as T[],
    run: (sql: string, params: SqlParams = []) => {
      db.prepare(sql).run(...params);
    },
  };
  return { db, executor, close: () => db.close() };
}

/** The app's real migrations (the `.sql` files are inlined by babel). */
export function loadAppMigrations(): Migration[] {
  return readMigrations(migrationBundle);
}

export function foreignKeysEnabled(executor: SqlExecutor): number {
  return executor.all<{ foreign_keys: number }>("PRAGMA foreign_keys")[0]
    .foreign_keys;
}

export function tableNames(executor: SqlExecutor): string[] {
  return executor
    .all<{
      name: string;
    }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    )
    .map((row) => row.name);
}

export function columnNames(executor: SqlExecutor, table: string): string[] {
  return executor
    .all<{ name: string }>(`SELECT name FROM pragma_table_info(?)`, [table])
    .map((row) => row.name);
}

export function countRows(executor: SqlExecutor, table: string): number {
  return executor.all<{ n: number }>(`SELECT COUNT(*) AS n FROM "${table}"`)[0]
    .n;
}

/** Full `sqlite_master` dump, to assert a failed migration changed no schema. */
export function schemaSnapshot(
  executor: SqlExecutor,
): { type: string; name: string; sql: string | null }[] {
  return executor.all<{ type: string; name: string; sql: string | null }>(
    "SELECT type, name, sql FROM sqlite_master ORDER BY type, name",
  );
}

/**
 * drizzle-orm's previous runner (`SQLiteSyncDialect.migrate`), reduced to what
 * matters: one `BEGIN … COMMIT` around every pending migration with whatever
 * `foreign_keys` setting the connection already had, and `hash` '' /
 * `created_at` = journal `when` bookkeeping. Used to build databases "migrated
 * by the old app" and to show the cascade the new runner prevents.
 */
export function legacyDrizzleMigrate(
  executor: SqlExecutor,
  migrations: Migration[],
): void {
  executor.exec(
    `CREATE TABLE IF NOT EXISTS "__drizzle_migrations" (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at numeric)`,
  );
  const [last] = executor.all<{ created_at: number }>(
    `SELECT created_at FROM "__drizzle_migrations" ORDER BY created_at DESC LIMIT 1`,
  );
  executor.exec("BEGIN");
  try {
    for (const migration of migrations) {
      if (last && Number(last.created_at) >= migration.folderMillis) continue;
      for (const statement of migration.statements) executor.exec(statement);
      executor.run(
        `INSERT INTO "__drizzle_migrations" ("hash", "created_at") VALUES (?, ?)`,
        ["", migration.folderMillis],
      );
    }
    executor.exec("COMMIT");
  } catch (error) {
    executor.exec("ROLLBACK");
    throw error;
  }
}

/**
 * A migration that is not in the app's bundle, run through the real
 * `readMigrations` so it is split exactly like the shipped ones. `when` defaults
 * to one second after the newest real migration.
 */
export function syntheticMigration(
  tag: string,
  sql: string,
  when?: number,
): Migration {
  const real = loadAppMigrations();
  const idx = real.length;
  const [migration] = readMigrations({
    journal: {
      entries: [
        {
          idx,
          when: when ?? real[real.length - 1].folderMillis + 1000,
          tag,
          breakpoints: true,
        },
      ],
    },
    migrations: { [`m${idx.toString().padStart(4, "0")}`]: sql },
  });
  return migration;
}
