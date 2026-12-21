import type { SQLiteDatabase } from "expo-sqlite";

import type { SqlExecutor } from "@/db/migrate";

/** expo-sqlite's synchronous API, shaped for the pure runner in migrate.ts. */
export function createExpoExecutor(database: SQLiteDatabase): SqlExecutor {
  return {
    exec: (sql) => database.execSync(sql),
    all: <T>(sql: string, params: (string | number | null)[] = []) =>
      database.getAllSync<T>(sql, params),
    run: (sql, params = []) => {
      database.runSync(sql, params);
    },
  };
}
