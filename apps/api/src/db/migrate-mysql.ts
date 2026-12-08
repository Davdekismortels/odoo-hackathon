import "dotenv/config";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import mysql from "mysql2/promise";
import { buildMysqlSslConfig } from "./index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const schemaPath = path.join(__dirname, "../../mysql/schema.sql");

export async function runMysqlMigrations() {
  const sqlText = fs.readFileSync(schemaPath, "utf8");
  const ssl = buildMysqlSslConfig();

  const pool = process.env.DATABASE_URL?.startsWith("mysql")
    ? mysql.createPool({
        uri: process.env.DATABASE_URL,
        multipleStatements: true,
        ssl,
      })
    : mysql.createPool({
        host: process.env.MYSQL_HOST,
        port: parseInt(process.env.MYSQL_PORT || "3306", 10),
        user: process.env.MYSQL_USER,
        password: process.env.MYSQL_PASSWORD,
        database: process.env.MYSQL_DATABASE || "traveloop_db",
        multipleStatements: true,
        ssl,
      });

  try {
    await pool.query(sqlText);
  } finally {
    await pool.end();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runMysqlMigrations()
    .then(() => {
      console.log("MySQL schema migrated successfully.");
      process.exit(0);
    })
    .catch((err) => {
      console.error("MySQL migration failed:", err);
      process.exit(1);
    });
}
