import { BookingStatus, Prisma, PrismaClient, UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { createApp } from "../src/app";
import { createToken } from "../src/auth";

process.env.JWT_SECRET = "test-secret-that-is-long-enough-for-jwt";

const user = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Test User",
  email: "user@example.com",
  role: UserRole.USER,
};
const secondUser = { ...user, id: "22222222-2222-4222-8222-222222222222" };
const admin = { ...user, id: "33333333-3333-4333-8333-333333333333", role: UserRole.ADMIN };
const eventId = "44444444-4444-4444-8444-444444444444";
const bookingId = "55555555-5555-4555-8555-555555555555";

let prisma: Record<string, any>;
let event: Record<string, any>;
let booking: Record<string, any>;
let app: ReturnType<typeof createApp>;
const tokenFor = (subject: { id: string; role: UserRole }) => createToken({ id: subject.id, role: subject.role });
const auth = (subject: { id: string; role: UserRole }) => ({ Authorization: `Bearer ${tokenFor(subject)}` });

beforeEach(() => {
  event = {
    id: eventId,
    eventCode: "EVT-1",
    name: "Live show",
    description: "A show",
    venue: "Hall",
    category: "Music",
    date: new Date(Date.now() + 86_400_000),
    price: new Prisma.Decimal(25),
    availableSeats: 10,
  };
  booking = {
    id: bookingId,
    userId: user.id,
    eventId,
    tickets: 2,
    pricePerTicket: new Prisma.Decimal(25),
    totalPrice: new Prisma.Decimal(50),
    status: BookingStatus.BOOKED,
    bookedAt: new Date(),
    event,
  };
  prisma = {
    user: {
      create: vi.fn(async ({ data, select }: any) => ({
        id: user.id, name: data.name, email: data.email, role: UserRole.USER,
        createdAt: new Date(), ...(select ? {} : { passwordHash: data.passwordHash }),
      })),
      findUnique: vi.fn(),
    },
    event: {
      findMany: vi.fn(async () => [event]),
      findUnique: vi.fn(async () => event),
      findUniqueOrThrow: vi.fn(async () => event),
      create: vi.fn(async ({ data }: any) => ({ ...event, ...data })),
      update: vi.fn(async ({ data }: any) => {
        if (data.availableSeats?.increment !== undefined) event.availableSeats += data.availableSeats.increment;
        if (data.availableSeats?.decrement !== undefined) event.availableSeats -= data.availableSeats.decrement;
        return { ...event, ...data };
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        if (where.id !== event.id || (where.availableSeats?.gte !== undefined &&
          event.availableSeats < where.availableSeats.gte)) return { count: 0 };
        if (data.availableSeats?.decrement !== undefined) event.availableSeats -= data.availableSeats.decrement;
        if (data.availableSeats?.increment !== undefined) event.availableSeats += data.availableSeats.increment;
        return { count: 1 };
      }),
      delete: vi.fn(),
    },
    booking: {
      create: vi.fn(async ({ data }: any) => ({ ...booking, ...data, event })),
      findMany: vi.fn(async () => [booking]),
      findUnique: vi.fn(async () => booking),
      findUniqueOrThrow: vi.fn(async () => ({ ...booking, event })),
      updateMany: vi.fn(async ({ where, data }: any) => {
        if (booking.id !== where.id || booking.userId !== where.userId ||
          booking.status !== where.status || booking.event.date <= new Date()) return { count: 0 };
        Object.assign(booking, data);
        return { count: 1 };
      }),
    },
    $transaction: vi.fn(async (callback: any) => callback(prisma)),
  };
  app = createApp(prisma as unknown as PrismaClient);
});

describe("authentication and access control", () => {
  it("registers users with a hashed password and does not permit self-assigned admin", async () => {
    const response = await request(app).post("/api/auth/register").send({
      name: "New User", email: "NEW@example.com", password: "password123", role: "ADMIN",
    });
    expect(response.status).toBe(201);
    expect(response.body.user.role).toBe("USER");
    const saved = prisma.user.create.mock.calls[0][0].data;
    expect(saved.email).toBe("new@example.com");
    expect(await bcrypt.compare("password123", saved.passwordHash)).toBe(true);
    expect(response.body.token).toBeTruthy();
  });

  it("rejects invalid registration and login credentials", async () => {
    expect((await request(app).post("/api/auth/register").send({ email: "bad" })).status).toBe(400);
    prisma.user.findUnique.mockResolvedValue(null);
    const response = await request(app).post("/api/auth/login").send({
      email: "user@example.com", password: "wrongpass",
    });
    expect(response.status).toBe(401);
  });

  it("authenticates an existing user and returns the signed-in user", async () => {
    const passwordHash = await bcrypt.hash("password123", 4);
    prisma.user.findUnique.mockResolvedValue({ ...user, passwordHash });
    const response = await request(app).post("/api/auth/login").send({
      email: "USER@example.com",
      password: "password123",
    });
    expect(response.status).toBe(200);
    expect(response.body.user).toMatchObject({ id: user.id, role: "USER" });
    expect(response.body.token).toBeTruthy();
  });

  it("requires authentication and restricts event administration to admins", async () => {
    const input = {
      eventCode: "E-1", name: "Event", description: "Description", venue: "Venue",
      category: "Music", date: new Date(Date.now() + 100000).toISOString(), price: 10, availableSeats: 5,
    };
    expect((await request(app).post("/api/events").send(input)).status).toBe(401);
    expect((await request(app).post("/api/events").set(auth(user)).send(input)).status).toBe(403);
    expect((await request(app).post("/api/events").set(auth(admin)).send(input)).status).toBe(201);
  });
});

describe("event routes", () => {
  it("lists upcoming events and applies search filters", async () => {
    const listed = await request(app).get("/api/events");
    expect(listed.status).toBe(200);
    expect(listed.body[0]).toMatchObject({
      id: eventId,
      eventCode: "EVT-1",
      startsAt: event.date.toISOString(),
      ticketPrice: 25,
      seatsAvailable: 10,
    });
    expect(listed.body[0]).not.toHaveProperty("date");
    expect(prisma.event.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ date: expect.objectContaining({ gt: expect.any(Date) }) }),
    }));
    const searched = await request(app).get("/api/events/search?name=live&venue=hall&category=music&minPrice=10&maxPrice=30");
    expect(searched.status).toBe(200);
    expect(prisma.event.findMany).toHaveBeenLastCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        name: { contains: "live", mode: "insensitive" },
        venue: { contains: "hall", mode: "insensitive" },
        category: { contains: "music", mode: "insensitive" },
        price: { gte: 10, lte: 30 },
      }),
    }));
    expect((await request(app).get("/api/events/search?minPrice=50&maxPrice=10")).status).toBe(400);
  });

  it("returns a conflict for a duplicate event code", async () => {
    prisma.event.create.mockRejectedValue(new Prisma.PrismaClientKnownRequestError(
      "Unique constraint failed", { code: "P2002", clientVersion: "test" },
    ));
    const response = await request(app).post("/api/events").set(auth(admin)).send({
      eventCode: "EVT-1", name: "Event", description: "Description", venue: "Hall",
      category: "Music", date: new Date(Date.now() + 100000).toISOString(), price: 10, availableSeats: 5,
    });
    expect(response.status).toBe(409);
  });

  it("updates and deletes events only for admins, and reports duplicate codes on update", async () => {
    const updated = await request(app).put(`/api/events/${eventId}`).set(auth(admin)).send({
      name: "Updated live show",
    });
    expect(updated.status).toBe(200);
    expect(updated.body.name).toBe("Updated live show");
    expect((await request(app).put(`/api/events/${eventId}`).set(auth(user)).send({ name: "No" })).status).toBe(403);

    prisma.event.update.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError(
      "Unique constraint failed", { code: "P2002", clientVersion: "test" },
    ));
    const duplicate = await request(app).put(`/api/events/${eventId}`).set(auth(admin)).send({ eventCode: "TAKEN" });
    expect(duplicate.status).toBe(409);

    expect((await request(app).delete(`/api/events/${eventId}`).set(auth(user))).status).toBe(403);
    expect((await request(app).delete(`/api/events/${eventId}`).set(auth(admin))).status).toBe(204);
  });

  it("lets admins add a positive number of seats", async () => {
    expect((await request(app).post(`/api/events/${eventId}/add-seats`).set(auth(user)).send({ seats: 5 })).status).toBe(403);
    expect((await request(app).post(`/api/events/${eventId}/add-seats`).set(auth(admin)).send({ seats: 0 })).status).toBe(400);
    const response = await request(app).post(`/api/events/${eventId}/add-seats`).set(auth(admin)).send({ seats: 5 });
    expect(response.status).toBe(200);
    expect(response.body.seatsAvailable).toBe(15);
  });
});

describe("booking lifecycle", () => {
  it("validates ticket counts, rejects past events and sold-out requests", async () => {
    expect((await request(app).post(`/api/events/${eventId}/book`).set(auth(user)).send({ tickets: 0 })).status).toBe(400);
    expect((await request(app).post(`/api/events/${eventId}/book`).set(auth(user)).send({ tickets: 1.5 })).status).toBe(400);
    expect(event.availableSeats).toBe(10);
    event.date = new Date(Date.now() - 1000);
    expect((await request(app).post(`/api/events/${eventId}/book`).set(auth(user)).send({ tickets: 1 })).status).toBe(400);
    event.date = new Date(Date.now() + 86_400_000);
    event.availableSeats = 1;
    const response = await request(app).post(`/api/events/${eventId}/book`).set(auth(user)).send({ tickets: 2 });
    expect(response.status).toBe(409);
    expect(event.availableSeats).toBe(1);
  });

  it("books at the current event price and prevents overselling under concurrent requests", async () => {
    event.availableSeats = 5;
    const result = await Promise.all([
      request(app).post(`/api/events/${eventId}/book`).set(auth(user)).send({ tickets: 4 }),
      request(app).post(`/api/events/${eventId}/book`).set(auth(secondUser)).send({ tickets: 4 }),
    ]);
    expect(result.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(event.availableSeats).toBe(1);
    const createArgs = prisma.booking.create.mock.calls[0][0];
    expect(createArgs.data.pricePerTicket.toString()).toBe("25");
    expect(createArgs.data.totalPrice.toString()).toBe("100");
    const successfulBooking = result.find((response) => response.status === 201)!;
    expect(successfulBooking.body).toMatchObject({
      id: bookingId,
      eventId,
      tickets: 4,
      totalPrice: 100,
      status: "BOOKED",
    });
    expect(successfulBooking.body.event.startsAt).toBe(event.date.toISOString());
    expect(successfulBooking.body).not.toHaveProperty("event.date");
  });

  it("scopes booking history to the signed-in user and rejects cancellation by another user", async () => {
    const history = await request(app).get("/api/bookings/me").set(auth(secondUser));
    expect(history.status).toBe(200);
    expect(prisma.booking.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: secondUser.id },
    }));
    const response = await request(app).post(`/api/bookings/${bookingId}/cancel`).set(auth(secondUser));
    expect(response.status).toBe(403);
  });

  it("cancels once before the event, restores seats, and rejects repeat or late cancellation", async () => {
    const response = await request(app).post(`/api/bookings/${bookingId}/cancel`).set(auth(user));
    expect(response.status).toBe(200);
    expect(response.body.status).toBe("CANCELLED");
    expect(response.body.totalPrice).toBe(50);
    expect(booking.cancelledAt).toBeInstanceOf(Date);
    expect(event.availableSeats).toBe(12);
    expect((await request(app).post(`/api/bookings/${bookingId}/cancel`).set(auth(user))).status).toBe(409);

    booking.status = BookingStatus.BOOKED;
    booking.event.date = new Date(Date.now() - 1000);
    expect((await request(app).post(`/api/bookings/${bookingId}/cancel`).set(auth(user))).status).toBe(400);
  });
});
