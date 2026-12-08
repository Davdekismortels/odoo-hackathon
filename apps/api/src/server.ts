import "dotenv/config";
import path from "path";
import { fileURLToPath } from "url";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { env } from "./config/env.js";
import { checkDbConnection, dbDialect } from "./db/index.js";
import { generalLimiter } from "./middleware/rateLimiter.js";
import { errorHandler, notFound } from "./middleware/errorHandler.js";
import { logger } from "./utils/logger.js";

// Route imports
import authRoutes from "./routes/auth.routes.js";
import tripRoutes from "./routes/trip.routes.js";
import itineraryRoutes from "./routes/itinerary.routes.js";
import packingNotesRoutes from "./routes/packing-notes.routes.js";
import publicRoutes from "./routes/public.routes.js";
import exploreRoutes from "./routes/explore.routes.js";

const app = express();

// Trust first proxy (Render / Netlify reverse proxy) so rate-limiting uses client IP
app.set("trust proxy", 1);

// ==================== SECURITY ====================
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:", "https:"],
        connectSrc: ["'self'", "https:"],
        frameAncestors: ["'none'"],
        objectSrc: ["'none'"],
      },
    },
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
  })
);

const allowedOrigins = env.CORS_ORIGIN.split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

// ==================== BODY PARSING ====================
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));

// ==================== RATE LIMITING ====================
app.use("/api/", generalLimiter);

// ==================== ROUTES ====================
app.get("/api/health", async (_req, res) => {
  const dbConnected = await checkDbConnection();
  res.status(200).json({
    status: dbConnected ? "ok" : "degraded",
    dbDialect,
    dbConnected,
    timestamp: new Date().toISOString(),
  });
});

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/trips/:tripId", itineraryRoutes);
app.use("/api/v1/trips/:tripId", packingNotesRoutes);
app.use("/api/v1/trips", tripRoutes);
app.use("/api/v1", publicRoutes);
app.use("/api/v1/explore", exploreRoutes);

// ==================== ERROR HANDLING ====================
app.use(notFound);
app.use(errorHandler);

// ==================== START ====================
const isDirectExecution =
  typeof import.meta?.url === "string" &&
  !process.env.NETLIFY &&
  !process.env.AWS_LAMBDA_FUNCTION_NAME &&
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  app.listen(env.API_PORT, () => {
    logger.info(
      {
        host: env.API_HOST,
        port: env.API_PORT,
        env: env.NODE_ENV,
        dbDialect,
      },
      `Traveloop API running at http://${env.API_HOST}:${env.API_PORT}`
    );
  });
}

export default app;
