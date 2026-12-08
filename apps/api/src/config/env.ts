import dotenv from "dotenv";
import crypto from "crypto";

dotenv.config();

const INSECURE_JWT_PLACEHOLDERS = new Set([
  "super-secret-dev-key-change-me",
  "change-me",
  "secret",
  "jwt-secret",
  "your-secret-key",
  "dev-secret",
]);

export function validateJwtSecretForProduction(secret: string | undefined): string | null {
  if (!secret || secret.trim().length < 32) {
    return "FATAL: JWT_SECRET must be set to at least 32 characters in production.";
  }
  const normalized = secret.trim().toLowerCase();
  if (
    INSECURE_JWT_PLACEHOLDERS.has(normalized) ||
    normalized.includes("change-me") ||
    normalized.includes("super-secret-dev")
  ) {
    return "FATAL: JWT_SECRET cannot use a default or placeholder value in production.";
  }
  return null;
}

// Guard: In production, JWT_SECRET must be explicitly set and strong (>= 32 chars, non-placeholder)
if (process.env.NODE_ENV === "production") {
  const errorMsg = validateJwtSecretForProduction(process.env.JWT_SECRET);
  if (errorMsg) {
    console.error(errorMsg);
    process.exit(1);
  }
}

const randomDevSecret = crypto.randomBytes(32).toString("hex");
const rawDialect = (process.env.DB_DIALECT || "sqlite").trim().toLowerCase();
const dbDialect = rawDialect === "mysql" ? "mysql" : "sqlite";

export const env = {
  NODE_ENV: (process.env.NODE_ENV || "development").trim(),
  API_PORT: parseInt((process.env.PORT || process.env.API_PORT || "4000").trim(), 10),
  API_HOST: (process.env.API_HOST || "localhost").trim(),
  CORS_ORIGIN: (process.env.CORS_ORIGIN || "http://localhost:5173").trim(),
  // Falls back to a randomly generated secret in development/test
  JWT_SECRET: (process.env.JWT_SECRET || randomDevSecret).trim(),
  JWT_EXPIRY: (process.env.JWT_EXPIRY || "15m").trim(),
  REFRESH_TOKEN_EXPIRY: (process.env.REFRESH_TOKEN_EXPIRY || "7d").trim(),
  DB_DIALECT: dbDialect as "sqlite" | "mysql",
  DATABASE_URL: (process.env.DATABASE_URL || "file:./traveloop.db").trim(),
  MYSQL_HOST: (process.env.MYSQL_HOST || "").trim(),
  MYSQL_PORT: parseInt((process.env.MYSQL_PORT || "3306").trim(), 10),
  MYSQL_USER: (process.env.MYSQL_USER || "").trim(),
  MYSQL_PASSWORD: (process.env.MYSQL_PASSWORD || "").replace(/[\r\n]+/g, "").trim(),
  MYSQL_DATABASE: (process.env.MYSQL_DATABASE || "traveloop_db").trim(),
  MYSQL_SSL_CA: (process.env.MYSQL_SSL_CA || "").trim(),
  MYSQL_SSL_REJECT_UNAUTHORIZED: (process.env.MYSQL_SSL_REJECT_UNAUTHORIZED || "").trim() !== "false",
  NOMINATIM_BASE_URL: (process.env.NOMINATIM_BASE_URL || "https://nominatim.openstreetmap.org").trim(),
  OVERPASS_BASE_URL: (process.env.OVERPASS_BASE_URL || "https://overpass-api.de/api/interpreter").trim(),
} as const;
