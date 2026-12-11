import { z } from "zod";
import { HttpError } from "./errors";

const futureDate = z.coerce.date().refine((value) => value > new Date(), {
  message: "Date must be in the future",
});

export const registerSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(8).max(128),
});

export const loginSchema = z.object({
  email: z.string().trim().email().transform((value) => value.toLowerCase()),
  password: z.string().min(1),
});

const eventFieldsSchema = z.object({
  eventCode: z.string().trim().min(1).max(50),
  name: z.string().trim().min(1).max(150),
  description: z.string().trim().max(5000).default(""),
  venue: z.string().trim().min(1).max(200),
  category: z.string().trim().min(1).max(100),
  date: futureDate,
  price: z.coerce.number().finite().min(0).max(99999999.99),
  availableSeats: z.number().int().min(0).max(10000000),
});

function normalizeEventFields(input: unknown): unknown {
  if (!input || typeof input !== "object" || Array.isArray(input)) return input;
  const value = input as Record<string, unknown>;
  const normalized = { ...value };
  if (value.startsAt !== undefined || value.date !== undefined) normalized.date = value.startsAt ?? value.date;
  if (value.ticketPrice !== undefined || value.price !== undefined) normalized.price = value.ticketPrice ?? value.price;
  if (value.seatsAvailable !== undefined || value.availableSeats !== undefined) {
    normalized.availableSeats = value.seatsAvailable ?? value.availableSeats;
  }
  return normalized;
}

export const eventSchema = z.preprocess(normalizeEventFields, eventFieldsSchema);
export const eventUpdateSchema = z.preprocess(normalizeEventFields, eventFieldsSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  { message: "At least one field must be provided" },
));

export const bookingSchema = z.object({
  tickets: z.number().int().positive().max(10000),
});

export const addSeatsSchema = z.object({
  seats: z.number().int().positive().max(10000000),
});

export function parseId(value: string): string {
  const parsed = z.string().uuid().safeParse(value);
  if (!parsed.success) throw new HttpError(400, "Invalid identifier");
  return parsed.data;
}

export function parseSearch(query: Record<string, unknown>) {
  const schema = z.object({
    name: z.string().trim().max(150).optional(),
    venue: z.string().trim().max(200).optional(),
    category: z.string().trim().max(100).optional(),
    fromDate: z.coerce.date().optional(),
    toDate: z.coerce.date().optional(),
    minPrice: z.coerce.number().finite().min(0).optional(),
    maxPrice: z.coerce.number().finite().min(0).optional(),
  }).refine(
    (value) => !value.fromDate || !value.toDate || value.fromDate <= value.toDate,
    { message: "fromDate must be before or equal to toDate" },
  ).refine(
    (value) => value.minPrice === undefined || value.maxPrice === undefined || value.minPrice <= value.maxPrice,
    { message: "minPrice must be less than or equal to maxPrice" },
  );
  const result = schema.safeParse(query);
  if (!result.success) throw result.error;
  return result.data;
}
