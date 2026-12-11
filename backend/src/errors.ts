import { Prisma } from "@prisma/client";
import { ErrorRequestHandler } from "express";
import { ZodError } from "zod";

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof ZodError) {
    res.status(400).json({
      error: "Validation failed",
      message: "Validation failed",
      details: error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    });
    return;
  }
  if (error instanceof HttpError) {
    res.status(error.status).json({
      error: error.message,
      message: error.message,
      ...(error.details ? { details: error.details } : {}),
    });
    return;
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      res.status(409).json({
        error: "A record with that unique value already exists",
        message: "A record with that unique value already exists",
      });
      return;
    }
    if (error.code === "P2003" || error.code === "P2014") {
      res.status(409).json({
        error: "This record is referenced by existing bookings",
        message: "This record is referenced by existing bookings",
      });
      return;
    }
    if (error.code === "P2025") {
      res.status(404).json({ error: "Record not found", message: "Record not found" });
      return;
    }
  }
  console.error(error);
  res.status(500).json({ error: "Internal server error", message: "Internal server error" });
};
