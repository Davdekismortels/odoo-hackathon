import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import mysql from "mysql2/promise";
import { drizzle as drizzleSqliteProxy, type SqliteRemoteDatabase } from "drizzle-orm/sqlite-proxy";
import { drizzle as drizzleMysql } from "drizzle-orm/mysql2";
import Database from "./sqlite-polyfill.js";
import * as sqliteSchema from "./schema.js";
import * as mysqlSchema from "./schema.mysql.js";
import { env } from "../config/env.js";

const __dirname =
  typeof import.meta?.url === "string"
    ? path.dirname(fileURLToPath(import.meta.url))
    : process.cwd();
const apiRoot = path.resolve(__dirname, "../..");

export const dbDialect = env.DB_DIALECT;
const isMysql = dbDialect === "mysql";

export function buildMysqlSslConfig(): { rejectUnauthorized: boolean; ca?: string } {
  const rawCa = env.MYSQL_SSL_CA?.trim();
  let ca: string | undefined;
  if (rawCa) {
    if (rawCa.includes("-----BEGIN")) {
      ca = rawCa.replace(/\\n/g, "\n");
    } else if (fs.existsSync(rawCa)) {
      ca = fs.readFileSync(rawCa, "utf8");
    }
  }
  return {
    rejectUnauthorized: env.MYSQL_SSL_REJECT_UNAUTHORIZED,
    ...(ca ? { ca } : {}),
  };
}

function normalizeSqliteParams(params: unknown[]): Array<null | number | bigint | string | Uint8Array> {
  return params.map((p) => {
    if (p === undefined || p === null) return null;
    if (typeof p === "boolean") return p ? 1 : 0;
    return p as number | bigint | string | Uint8Array;
  });
}

let sqliteInstance: Database | null = null;
let mysqlPool: mysql.Pool | null = null;
let drizzleInstance: SqliteRemoteDatabase<typeof sqliteSchema>;

if (isMysql) {
  const ssl = buildMysqlSslConfig();
  mysqlPool = env.DATABASE_URL.startsWith("mysql")
    ? mysql.createPool({
        uri: env.DATABASE_URL,
        ssl,
        connectTimeout: 4000,
        waitForConnections: true,
        connectionLimit: 10,
        enableKeepAlive: true,
      })
    : mysql.createPool({
        host: env.MYSQL_HOST,
        port: env.MYSQL_PORT,
        user: env.MYSQL_USER,
        password: env.MYSQL_PASSWORD,
        database: env.MYSQL_DATABASE,
        ssl,
        connectTimeout: 4000,
        waitForConnections: true,
        connectionLimit: 10,
        enableKeepAlive: true,
      });

  drizzleInstance = drizzleMysql(mysqlPool, {
    schema: mysqlSchema,
    mode: "default",
  }) as unknown as SqliteRemoteDatabase<typeof sqliteSchema>;
} else {
  const rawPath = env.DATABASE_URL.replace(/^file:/, "");
  const dbPath =
    rawPath === ":memory:"
      ? ":memory:"
      : path.isAbsolute(rawPath)
        ? rawPath
        : path.resolve(apiRoot, rawPath || "traveloop.db");

  sqliteInstance = new Database(dbPath);
  if (dbPath !== ":memory:") {
    sqliteInstance.pragma("journal_mode = WAL");
  }
  sqliteInstance.pragma("foreign_keys = ON");

  drizzleInstance = drizzleSqliteProxy(
    async (sqlStr, params, method) => {
      if (!sqliteInstance) throw new Error("SQLite database is closed");
      const stmt = sqliteInstance.prepare(sqlStr);
      const bound = normalizeSqliteParams(params);
      if (method === "run") {
        stmt.run(...bound);
        return { rows: [] };
      }
      stmt.setReturnArrays(true);
      if (method === "get") {
        const row = stmt.get(...bound) as unknown[] | undefined;
        return { rows: row as any };
      }
      const rows = stmt.all(...bound) as unknown[][];
      return { rows };
    },
    { schema: sqliteSchema }
  );
}

export const db = drizzleInstance;

// Re-export dialect-matched Drizzle table definitions typed against the shared table shapes
export const users = (isMysql ? mysqlSchema.users : sqliteSchema.users) as typeof sqliteSchema.users;
export const sessions = (isMysql ? mysqlSchema.sessions : sqliteSchema.sessions) as typeof sqliteSchema.sessions;
export const passwordResetTokens = (isMysql ? mysqlSchema.passwordResetTokens : sqliteSchema.passwordResetTokens) as typeof sqliteSchema.passwordResetTokens;
export const auditLogs = (isMysql ? mysqlSchema.auditLogs : sqliteSchema.auditLogs) as typeof sqliteSchema.auditLogs;
export const countries = (isMysql ? mysqlSchema.countries : sqliteSchema.countries) as typeof sqliteSchema.countries;
export const cities = (isMysql ? mysqlSchema.cities : sqliteSchema.cities) as typeof sqliteSchema.cities;
export const activities = (isMysql ? mysqlSchema.activities : sqliteSchema.activities) as typeof sqliteSchema.activities;
export const trips = (isMysql ? mysqlSchema.trips : sqliteSchema.trips) as typeof sqliteSchema.trips;
export const stops = (isMysql ? mysqlSchema.stops : sqliteSchema.stops) as typeof sqliteSchema.stops;
export const stopActivities = (isMysql ? mysqlSchema.stopActivities : sqliteSchema.stopActivities) as typeof sqliteSchema.stopActivities;
export const budgetEntries = (isMysql ? mysqlSchema.budgetEntries : sqliteSchema.budgetEntries) as typeof sqliteSchema.budgetEntries;
export const packingItems = (isMysql ? mysqlSchema.packingItems : sqliteSchema.packingItems) as typeof sqliteSchema.packingItems;
export const tripNotes = (isMysql ? mysqlSchema.tripNotes : sqliteSchema.tripNotes) as typeof sqliteSchema.tripNotes;
export const publicItineraries = (isMysql ? mysqlSchema.publicItineraries : sqliteSchema.publicItineraries) as typeof sqliteSchema.publicItineraries;
export const savedDestinations = (isMysql ? mysqlSchema.savedDestinations : sqliteSchema.savedDestinations) as typeof sqliteSchema.savedDestinations;
export const tripClones = (isMysql ? mysqlSchema.tripClones : sqliteSchema.tripClones) as typeof sqliteSchema.tripClones;

/** Format UTC timestamp compatible with both SQLite datetime('now') and MySQL DATETIME */
export function toDbTimestamp(date: Date = new Date()): string {
  return date.toISOString().slice(0, 19).replace("T", " ");
}

/** Execute an async callback inside a database transaction across both SQLite and MySQL */
export async function withTransaction<T>(
  fn: (tx: SqliteRemoteDatabase<typeof sqliteSchema>) => Promise<T>
): Promise<T> {
  if (isMysql) {
    return (drizzleInstance as any).transaction(async (tx: any) => fn(tx));
  }
  return drizzleInstance.transaction(async (tx) => fn(tx as unknown as SqliteRemoteDatabase<typeof sqliteSchema>));
}

export async function checkDbConnection(): Promise<boolean> {
  try {
    if (isMysql && mysqlPool) {
      await Promise.race([
        mysqlPool.query("SELECT 1"),
        new Promise((_, reject) => setTimeout(() => reject(new Error("MySQL health check timeout")), 3000)),
      ]);
      return true;
    }
    if (sqliteInstance) {
      sqliteInstance.prepare("SELECT 1").get();
      return true;
    }
    return false;
  } catch (err) {
    console.error("[checkDbConnection] Database health check failed:", err instanceof Error ? err.message : err);
    return false;
  }
}

export async function closeDb(): Promise<void> {
  if (mysqlPool) {
    await mysqlPool.end();
    mysqlPool = null;
  }
  if (sqliteInstance) {
    sqliteInstance.close();
    sqliteInstance = null;
  }
}

export function getRawDb() {
  return sqliteInstance;
}
