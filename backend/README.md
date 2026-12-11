# Event Ticket Booking API

Express + TypeScript REST API with PostgreSQL persistence through Prisma.

## Setup

1. Use Node.js 20+ and PostgreSQL.
2. From `backend`, copy `.env.example` to `.env` and set `DATABASE_URL` and a private `JWT_SECRET` of at least 24 characters.
3. Install and initialize:

   ```sh
   npm install
   npm run db:generate
   npm run db:migrate
   npm run dev
   ```

The API listens on port `3001` by default. `npm run db:migrate` applies the checked-in Prisma migration. For development, `npm run db:dev` creates/applies migrations from the schema.

## Authentication and authorization

Register with `POST /api/auth/register` using `{ "name", "email", "password" }`; new registrations are always `USER`. Login with `POST /api/auth/login` using `{ "email", "password" }`. Both return `{ user, token }`. Send the JWT as `Authorization: Bearer <token>`. Admin access must be provisioned through a trusted administrative process by setting the user's database `role` to `ADMIN`; public registration never accepts a role.

## Routes

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` | Public | Create a user |
| POST | `/api/auth/login` | Public | Get a JWT |
| GET | `/api/events` | Public | List upcoming events |
| GET | `/api/events/search` | Public | Filter by `name`, `venue`, `category`, `fromDate`, `toDate`, `minPrice`, `maxPrice` |
| POST | `/api/events` | Admin | Create event |
| PUT | `/api/events/:id` | Admin | Update event |
| DELETE | `/api/events/:id` | Admin | Delete event without bookings |
| POST | `/api/events/:id/book` | User | Book `{ "tickets": positiveInteger }` |
| POST | `/api/events/:id/add-seats` | Admin | Add `{ "seats": positiveInteger }` |
| GET | `/api/bookings/me` | User | List current user's bookings |
| POST | `/api/bookings/:id/cancel` | Owner | Cancel before the event and restore seats |

Dates are ISO-8601 timestamps. Event creation/update requires a future event date. Prices are nonnegative. Booking price and total are persisted as decimal snapshots, so later event price changes do not alter past bookings. A booking has a status and booking/cancellation timestamps.

Event request bodies accept the frontend names `startsAt`, `ticketPrice`, and `seatsAvailable` (legacy `date`, `price`, and `availableSeats` are also accepted). Event responses expose `id`, `eventCode`, `name`, `venue`, `category`, `startsAt` (ISO timestamp), `ticketPrice`, and `seatsAvailable`. Booking responses expose `id`, `eventId`, serialized `event`, `tickets`, numeric `totalPrice`, `bookedAt`, and `status`. Collection routes return direct JSON arrays. Errors include both `error` and `message` with the same human-readable text.

Seat claims use a conditional `UPDATE ... WHERE availableSeats >= tickets` inside a Prisma transaction. PostgreSQL serializes conflicting row updates, preventing concurrent requests from overselling. Cancellation similarly changes only an active, owner-matched booking and restores its ticket count transactionally. Event codes and user email addresses are unique.

Errors use JSON `{ "error": "...", "details"?: [...] }` with appropriate 4xx status codes. API tests use Vitest and Supertest; run `npm test` and `npm run typecheck`.
