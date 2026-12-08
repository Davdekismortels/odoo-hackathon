import path from "path";
import { fileURLToPath } from "url";
import { migrate } from "drizzle-orm/sqlite-proxy/migrator";
import { db, dbDialect, closeDb, getRawDb } from "./index.js";
import { runMysqlMigrations } from "./migrate-mysql.js";
import { logger } from "../utils/logger.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsFolder = path.resolve(__dirname, "../../drizzle");

export async function runMigrations(): Promise<void> {
  if (dbDialect === "mysql") {
    await runMysqlMigrations();
  } else {
    const raw = getRawDb();
    if (!raw) throw new Error("SQLite instance is not initialized");
    await migrate(
      db,
      async (queries) => {
        if (queries.length === 0) return;
        raw.exec("BEGIN");
        try {
          for (const query of queries) {
            raw.exec(query);
          }
          raw.exec("COMMIT");
        } catch (err) {
          raw.exec("ROLLBACK");
          throw err;
        }
      },
      { migrationsFolder }
    );
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  logger.info({ dialect: dbDialect }, "Running database migrations...");
  runMigrations()
    .then(async () => {
      logger.info("Migrations applied successfully.");
      await closeDb();
      process.exit(0);
    })
    .catch(async (err) => {
      logger.error({ err }, "Migration failed");
      await closeDb();
      process.exit(1);
    });
}
