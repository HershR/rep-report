import { drizzle } from "drizzle-orm/expo-sqlite";
import { openDatabaseSync } from "expo-sqlite";

import * as schema from "@/db/schema";

export const sqlite = openDatabaseSync("rep-report.db");
// `foreign_keys` is deliberately NOT switched on here: migrations must run with
// it off (see migrate.ts). `runAppMigrations` turns it on once they're done, and
// nothing may touch the database before `initializeDatabase` resolves.
export const db = drizzle(sqlite, { schema });

export type Database = typeof db;
