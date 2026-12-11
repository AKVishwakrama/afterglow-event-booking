import cors from "cors";
import express, { NextFunction, Request, Response } from "express";
import { Booking, Event, Prisma, PrismaClient, UserRole } from "@prisma/client";
import { authenticate, createToken, hashPassword, requireAdmin, verifyPassword } from "./auth";
import { errorHandler, HttpError } from "./errors";
import {
  addSeatsSchema,
  bookingSchema,
  eventSchema,
  eventUpdateSchema,
  loginSchema,
  parseId,
  parseSearch,
  registerSchema,
} from "./validation";

const asyncHandler =
  (handler: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) =>
    Promise.resolve(handler(req, res, next)).catch(next);

function serializeEvent(event: Event) {
  return {
    id: event.id,
    eventCode: event.eventCode,
    name: event.name,
    venue: event.venue,
    category: event.category,
    description: event.description,
    startsAt: new Date(event.date).toISOString(),
    ticketPrice: Number(event.price),
    seatsAvailable: event.availableSeats,
  };
}

function serializeBooking(booking: Booking & { event: Event }) {
  return {
    id: booking.id,
    eventId: booking.eventId,
    event: booking.event ? serializeEvent(booking.event) : undefined,
    tickets: booking.tickets,
    totalPrice: Number(booking.totalPrice),
    bookedAt: new Date(booking.bookedAt).toISOString(),
    status: booking.status,
  };
}

export function createApp(prisma: PrismaClient) {
  const app = express();
  const allowedOrigins = [
  "http://localhost:5173",
  "https://frontend-asp1tnafp-akvishwakramas-projects.vercel.app",
];

app.use(cors({
  origin: allowedOrigins,
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
}));
  app.use(express.json({ limit: "1mb" }));

  const api = express.Router();

  api.post("/auth/register", asyncHandler(async (req, res) => {
    const input = registerSchema.parse(req.body);
    const user = await prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash: await hashPassword(input.password),
      },
      select: { id: true, name: true, email: true, role: true, createdAt: true },
    });
    res.status(201).json({ user, token: createToken(user) });
  }));

  api.post("/auth/login", asyncHandler(async (req, res) => {
    const input = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: input.email } });
    if (!user || !(await verifyPassword(input.password, user.passwordHash))) {
      throw new HttpError(401, "Invalid email or password");
    }
    res.json({
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
      token: createToken(user),
    });
  }));

  api.get("/events", asyncHandler(async (_req, res) => {
    const events = await prisma.event.findMany({
      where: { date: { gt: new Date() } },
      orderBy: { date: "asc" },
    });
    res.json(events.map(serializeEvent));
  }));

  api.get("/events/search", asyncHandler(async (req, res) => {
    const filters = parseSearch(req.query as Record<string, unknown>);
    const where: Prisma.EventWhereInput = {
      date: {
        gt: new Date(),
        ...(filters.fromDate ? { gte: filters.fromDate } : {}),
        ...(filters.toDate ? { lte: filters.toDate } : {}),
      },
      ...(filters.name ? { name: { contains: filters.name, mode: "insensitive" } } : {}),
      ...(filters.venue ? { venue: { contains: filters.venue, mode: "insensitive" } } : {}),
      ...(filters.category ? { category: { contains: filters.category, mode: "insensitive" } } : {}),
      ...(filters.minPrice !== undefined || filters.maxPrice !== undefined
        ? { price: { ...(filters.minPrice !== undefined ? { gte: filters.minPrice } : {}),
          ...(filters.maxPrice !== undefined ? { lte: filters.maxPrice } : {}) } }
        : {}),
    };
    res.json((await prisma.event.findMany({ where, orderBy: { date: "asc" } })).map(serializeEvent));
  }));

  api.post("/events", authenticate, requireAdmin, asyncHandler(async (req, res) => {
    const input = eventSchema.parse(req.body);
    const event = await prisma.event.create({ data: input });
    res.status(201).json(serializeEvent(event));
  }));

  api.put("/events/:id", authenticate, requireAdmin, asyncHandler(async (req, res) => {
    const id = parseId(String(req.params.id));
    const input = eventUpdateSchema.parse(req.body);
    const event = await prisma.event.update({ where: { id }, data: input });
    res.json(serializeEvent(event));
  }));

  api.delete("/events/:id", authenticate, requireAdmin, asyncHandler(async (req, res) => {
    const id = parseId(String(req.params.id));
    await prisma.event.delete({ where: { id } });
    res.status(204).send();
  }));

  api.post("/events/:id/book", authenticate, asyncHandler(async (req, res) => {
    const eventId = parseId(String(req.params.id));
    const { tickets } = bookingSchema.parse(req.body);
    const userId = req.user!.id;
    const booking = await prisma.$transaction(async (tx) => {
      const event = await tx.event.findUnique({ where: { id: eventId } });
      if (!event) throw new HttpError(404, "Event not found");
      const now = new Date();
      if (event.date <= now) throw new HttpError(400, "Cannot book a past event");
      const claimed = await tx.event.updateMany({
        where: { id: eventId, date: { gt: now }, availableSeats: { gte: tickets } },
        data: { availableSeats: { decrement: tickets } },
      });
      if (claimed.count !== 1) {
        const current = await tx.event.findUnique({ where: { id: eventId } });
        if (!current) throw new HttpError(404, "Event not found");
        if (current.date <= now) throw new HttpError(400, "Cannot book a past event");
        throw new HttpError(409, "Not enough seats available");
      }
      const price = new Prisma.Decimal(event.price);
      return tx.booking.create({
        data: {
          userId,
          eventId,
          tickets,
          pricePerTicket: price,
          totalPrice: price.mul(tickets),
        },
        include: { event: true },
      });
    });
    res.status(201).json(serializeBooking(booking));
  }));

  api.post("/events/:id/add-seats", authenticate, requireAdmin, asyncHandler(async (req, res) => {
    const id = parseId(String(req.params.id));
    const { seats } = addSeatsSchema.parse(req.body);
    const changed = await prisma.event.updateMany({
      where: { id },
      data: { availableSeats: { increment: seats } },
    });
    if (changed.count !== 1) throw new HttpError(404, "Event not found");
    res.json(serializeEvent(await prisma.event.findUniqueOrThrow({ where: { id } })));
  }));

  api.get("/bookings/me", authenticate, asyncHandler(async (req, res) => {
    const bookings = await prisma.booking.findMany({
      where: { userId: req.user!.id },
      include: { event: true },
      orderBy: { bookedAt: "desc" },
    });
    res.json(bookings.map(serializeBooking));
  }));

  api.post("/bookings/:id/cancel", authenticate, asyncHandler(async (req, res) => {
    const bookingId = parseId(String(req.params.id));
    const userId = req.user!.id;
    const booking = await prisma.$transaction(async (tx) => {
      const existing = await tx.booking.findUnique({
        where: { id: bookingId },
        include: { event: true },
      });
      if (!existing) throw new HttpError(404, "Booking not found");
      if (existing.userId !== userId) throw new HttpError(403, "You do not own this booking");
      if (existing.status !== "BOOKED") throw new HttpError(409, "Booking has already been cancelled");
      const now = new Date();
      if (existing.event.date <= now) throw new HttpError(400, "Cannot cancel after the event has started");
      const updated = await tx.booking.updateMany({
        where: {
          id: bookingId,
          userId,
          status: "BOOKED",
          event: { date: { gt: now } },
        },
        data: { status: "CANCELLED", cancelledAt: now },
      });
      if (updated.count !== 1) {
        throw new HttpError(409, "Booking could not be cancelled; it may already be cancelled or the event has started");
      }
      await tx.event.update({
        where: { id: existing.eventId },
        data: { availableSeats: { increment: existing.tickets } },
      });
      return tx.booking.findUniqueOrThrow({
        where: { id: bookingId },
        include: { event: true },
      });
    });
    res.json(serializeBooking(booking));
  }));

  app.use("/api", api);
  app.use((_req, res) => res.status(404).json({ error: "Route not found", message: "Route not found" }));
  app.use(errorHandler);
  return app;
}
