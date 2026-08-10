import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { ApiError } from "../utils/ApiError.js";
import { logger } from "../utils/logger.js";

export function notFoundHandler(req: Request, res: Response) {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
    data: null,
    timestamp: new Date().toISOString(),
  });
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
      data: null,
      timestamp: new Date().toISOString(),
    });
  }

  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      message: err.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
      data: null,
      timestamp: new Date().toISOString(),
    });
  }

  const pgError = err as { code?: string; constraint?: string };
  if (pgError?.code === "23505") {
    return res.status(409).json({
      success: false,
      message: `Duplicate value violates unique constraint${pgError.constraint ? ` (${pgError.constraint})` : ""}`,
      data: null,
      timestamp: new Date().toISOString(),
    });
  }
  if (pgError?.code === "23503") {
    return res.status(409).json({
      success: false,
      message: "This record is referenced by other data and cannot be modified or deleted",
      data: null,
      timestamp: new Date().toISOString(),
    });
  }

  logger.error({ err, path: req.originalUrl }, "Unhandled error");
  const message = err instanceof Error ? err.message : "Internal server error";
  return res.status(500).json({
    success: false,
    message: process.env.NODE_ENV === "production" ? "Internal server error" : message,
    data: null,
    timestamp: new Date().toISOString(),
  });
}
