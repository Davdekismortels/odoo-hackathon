import pino from "pino";
import { env } from "../config/env.js";

export const logger = pino({
  level: env.NODE_ENV === "test" ? "silent" : process.env.LOG_LEVEL || "info",
  redact: {
    paths: [
      "authorization",
      "password",
      "refreshToken",
      "*.authorization",
      "*.password",
      "*.refreshToken",
      "req.headers.authorization",
      "headers.authorization",
      "body.password",
      "body.refreshToken",
    ],
    censor: "[REDACTED]",
  },
  ...(env.NODE_ENV === "development"
    ? {
        transport: {
          target: "pino-pretty",
          options: { colorize: true, translateTime: "SYS:standard" },
        },
      }
    : {}),
});
