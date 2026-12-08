import type { Request, Response, NextFunction } from "express";
import type { ApiResponse } from "@traveloop/shared";
import { logger } from "../utils/logger.js";

const CODE_TO_STATUS: Record<string, number> = {
  NOT_FOUND: 404,
  FORBIDDEN: 403,
  UNAUTHORIZED: 401,
  CONFLICT: 409,
  VALIDATION_ERROR: 422,
};

export function errorHandler(
  err: Error & { code?: string; status?: number },
  req: Request,
  res: Response,
  _next: NextFunction
) {
  const status = err.status ?? CODE_TO_STATUS[err.code ?? ""] ?? 500;
  const isServerError = status >= 500;

  if (isServerError) {
    logger.error(
      {
        err: { message: err.message, name: err.name, stack: err.stack },
        method: req.method,
        path: req.originalUrl,
      },
      "Unhandled server error"
    );
  }

  const response: ApiResponse = {
    success: false,
    error: {
      code: err.code ?? "INTERNAL_ERROR",
      message:
        isServerError && process.env.NODE_ENV === "production"
          ? "An unexpected error occurred"
          : err.message,
    },
  };

  res.status(status).json(response);
}

export function notFound(_req: Request, res: Response) {
  const response: ApiResponse = {
    success: false,
    error: { code: "NOT_FOUND", message: "Route not found" },
  };
  res.status(404).json(response);
}
