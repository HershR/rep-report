/**
 * The app's real drizzle driver (`drizzle-orm/expo-sqlite`) over an in-memory
 * `node:sqlite` database with every migration applied - so repository code runs
 * in jest unchanged, SQL included. Use it by mocking `@/db/client`:
 *
 *   jest.mock("@/db/client", () =>
 *     jest.requireActual<typeof import("../../helpers/expoDrizzle")>(
 *       "../../helpers/expoDrizzle",
 *     ).createTestDrizzle(),
 *   );
 *
 * Only the slice of expo-sqlite's synchronous API that the driver calls is
 * shimmed. `foreign_keys` is ON, as `runAppMigrations` leaves it in the app.
 */
import type { SQLInputValue, StatementSync } from "node:sqlite";

import { drizzle } from "drizzle-orm/expo-sqlite/driver";
import type { SQLiteDatabase } from "expo-sqlite";

import { runMigrations, type SqlExecutor } from "@/db/migrate";
import * as schema from "@/db/schema";

import { createTestDatabase, loadAppMigrations } from "./sqlite";

function shimStatement(statement: StatementSync) {
  const returnsRows = statement.columns().length > 0;
  return {
    executeSync(params: SQLInputValue[]) {
      if (returnsRows) {
        const rows = statement.all(...params);
        return {
          changes: 0,
          lastInsertRowId: 0,
          getAllSync: () => rows,
          getFirstSync: () => rows[0] ?? null,
        };
      }
      const result = statement.run(...params);
      return {
        changes: Number(result.changes),
        lastInsertRowId: Number(result.lastInsertRowid),
        getAllSync: () => [],
        getFirstSync: () => null,
      };
    },
    executeForRawResultSync(params: SQLInputValue[]) {
      statement.setReturnArrays(true);
      try {
        const rows = statement.all(...params);
        return { getAllSync: () => rows };
      } finally {
        statement.setReturnArrays(false);
      }
    },
    finalizeSync() {},
  };
}

export function createTestDrizzle() {
  const database = createTestDatabase();
  runMigrations(database.executor, loadAppMigrations());

  let statements = 0;
  const client = {
    prepareSync(source: string) {
      statements += 1;
      return shimStatement(database.db.prepare(source));
    },
  };

  const db = drizzle(client as unknown as SQLiteDatabase, { schema });
  const executor: SqlExecutor = database.executor;
  return {
    db,
    executor,
    /** Statements run so far (transaction BEGIN/COMMIT included). */
    statementCount: () => statements,
  };
}

export type TestDrizzle = ReturnType<typeof createTestDrizzle>;
