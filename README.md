# Afterglow

### Find your next moment.

Afterglow is an event discovery and ticket-booking application for people who would rather make plans than keep scrolling. Browse a small calendar of live music, ideas, sport, and theatre; find a date that works; and keep your tickets together in one place.

This project was built as a full-stack assessment using React, TypeScript, Express, and PostgreSQL. The goal was to make the experience feel welcoming while treating the less visible parts of booking - access control, inventory, and cancellation - with equal care.

[![CI](https://github.com/AKVishwakrama/afterglow-event-booking/actions/workflows/ci.yml/badge.svg)](https://github.com/AKVishwakrama/afterglow-event-booking/actions/workflows/ci.yml)
![React](https://img.shields.io/badge/React-18-149eca?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169e1?logo=postgresql&logoColor=white)

---

## At a glance

| | |
|---|---|
| **Explore** | Browse upcoming events and filter by name, venue, category, date range, and ticket price. |
| **Book** | Reserve a whole number of tickets while the API checks the event time and remaining inventory. |
| **Manage** | See your bookings and cancel your own confirmed booking before the event starts. |
| **Administer** | Create, update, and remove events, or add seats, using admin-only controls. |
| **Run** | Develop locally with PostgreSQL; validate changes with tests and a GitHub Actions workflow. |

## A look around

The interface is designed around the event itself: a warm editorial layout, oversized typography, photography, responsive event cards, and restrained motion. Search and filters stay close to the event list, and booking and account forms open in focused dialogs.

> Screenshots are not included yet. Add genuine captures of the running application before submitting the assessment; do not use concept art or mockups as if they were screenshots.

Suggested captures: `screenshots/discover.png`, `screenshots/my-tickets.png`, and `screenshots/admin-events.png`.

## What makes the booking flow dependable

A good-looking booking screen is only half of a ticketing system. The API is responsible for making the booking rules hold even when the browser is stale or requests overlap.

- **Seat claims are conditional and transactional.** The API decrements inventory only when the event is still in the future and has enough seats. The booking record is created in the same PostgreSQL transaction, preventing concurrent requests from overselling the event.
- **A booking keeps the price it was made at.** The ticket price and total are stored as decimal snapshots. A later event-price change does not rewrite a past booking.
- **Cancellation checks ownership and timing.** Only the booking owner can cancel; cancelled bookings cannot be cancelled again, and cancellation is refused after the event begins. The status change and seat restoration happen transactionally.
- **Event codes and email addresses are unique.** Duplicate values receive a conflict response rather than silently replacing an existing record.
- **Validation lives at the API boundary.** Request data is checked before it reaches database operations, with readable client errors for invalid ticket counts, dates, and filters.
- **Administrative privilege is not self-service.** Public registration always creates a regular user. An administrator must be provisioned through a trusted process.

## How it fits together

```mermaid
flowchart LR
    Browser[React + TypeScript SPA] -->|HTTP / JSON, bearer token| API[Express REST API]
    API -->|Validate input and authorize role| Rules[Booking and event rules]
    Rules -->|Prisma transactions| DB[(PostgreSQL)]
    CI[GitHub Actions] --> Checks[Migration, tests, and builds]
    CI -->|PostgreSQL service| DB
```

### Technology

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Lucide icons, responsive CSS, and reduced-motion support.
- **Backend:** Node.js, Express, TypeScript, Zod request validation, bcrypt password hashing, and JWT authentication.
- **Persistence:** PostgreSQL 16 with Prisma schema, checked-in SQL migration, indexes, foreign keys, unique constraints, and decimal prices.
- **Quality checks:** Vitest and Supertest API tests; GitHub Actions runs database migration, tests, and production builds.

## Run it locally

### Requirements

- Node.js 20 or newer and npm.
- PostgreSQL 16 or newer. Docker Desktop is optional if you already have PostgreSQL installed and running.

### 1. Configure the API

From the repository root in PowerShell:

```powershell
Copy-Item backend\.env.example backend\.env
```

Open `backend/.env` and set `DATABASE_URL` to a PostgreSQL database you can connect to. The example values expect a local database named `afterglow` and a PostgreSQL role named `afterglow`; use your own local credentials if they differ. Set `JWT_SECRET` to a long, random value. Never commit `.env` files or use the sample secret in a deployed environment.

For example, the expected local URL is:

```text
postgresql://afterglow:local-dev-only@localhost:5432/afterglow?schema=public
```

If you use Docker Desktop, the repository includes a local database service:

```powershell
docker compose up -d db
```

If Docker is not installed, start your local PostgreSQL service and create/configure a database and role matching the URL in `backend/.env` instead.

### 2. Install, migrate, and add demo data

Run from the repository root:

```powershell
npm ci
npm run db:generate --workspace backend
npm run db:migrate --workspace backend
npm run db:seed
```

The seed command is safe to rerun: it upserts two local demo accounts and four upcoming events. It does not create an administrator-registration endpoint.

### 3. Start the application

On a machine with enough memory, both apps can run together:

```powershell
npm run dev
```

If memory is limited, use **two separate terminals** and start each service once:

```powershell
# Terminal 1 - repository root
npm run dev:api
```

```powershell
# Terminal 2 - repository root
npm run dev:web
```

Open <http://localhost:5173>. The API listens at <http://localhost:3001>; a quick check is <http://localhost:3001/api/events>.

If you see `EADDRINUSE`, that server is already listening on its port. Reuse it rather than starting another copy. Multiple leftover Node/Vite servers can consume memory and make the development server unreliable.

### Local demo accounts

| Role | Email | Password |
|---|---|---|
| Admin | `admin@afterglow.local` | `Admin@123456` |
| Guest | `guest@afterglow.local` | `User@123456` |

These seed credentials are for local demonstration only. Change or remove the accounts and passwords before deploying anywhere accessible by others.

### Handy commands

| Command | What it does |
|---|---|
| `npm run dev:api` | Starts the Express API with watch mode. |
| `npm run dev:web` | Starts the Vite development server. |
| `npm test` | Runs the backend API tests. |
| `npm run typecheck --workspace backend` | Type-checks the backend. |
| `npm run build` | Builds the backend and frontend for production. |
| `npm run db:generate --workspace backend` | Generates the Prisma client. |
| `npm run db:migrate --workspace backend` | Applies checked-in PostgreSQL migrations. |
| `npm run db:seed` | Adds or refreshes local demo users and events. |

## API reference

Protected routes use `Authorization: Bearer <token>`. New registrations always receive the `USER` role. Event browsing is public; making a booking requires sign-in.

| Method | Route | Access | Description |
|---|---|---|---|
| `POST` | `/api/auth/register` | Public | Register a regular user. |
| `POST` | `/api/auth/login` | Public | Verify credentials and return a JWT. |
| `GET` | `/api/events` | Public | List upcoming events. |
| `GET` | `/api/events/search` | Public | Filter by `name`, `venue`, `category`, `fromDate`, `toDate`, `minPrice`, and `maxPrice`. |
| `POST` | `/api/events` | Admin | Create an event. |
| `PUT` | `/api/events/:id` | Admin | Update event details. |
| `DELETE` | `/api/events/:id` | Admin | Remove an event that is not referenced by bookings. |
| `POST` | `/api/events/:id/book` | Signed-in user | Book `{ "tickets": 2 }`. |
| `POST` | `/api/events/:id/add-seats` | Admin | Add capacity with `{ "seats": 50 }`. |
| `GET` | `/api/bookings/me` | Signed-in user | List the current user's bookings. |
| `POST` | `/api/bookings/:id/cancel` | Booking owner | Cancel before the event starts and restore the seats. |

Event request dates are ISO-8601 timestamps. The frontend-facing event response uses `startsAt`, `ticketPrice`, and `seatsAvailable`; the database uses `date`, `price`, and `availableSeats`. Booking responses include the event, ticket count, saved total, booking time, and status.

## Tests and continuous integration

The current backend suite contains **12 Vitest/Supertest tests** covering authentication, role checks, validation, event-code conflicts, event administration, ticket inventory, price snapshots, booking ownership, and cancellation. The tests mock the Prisma client and exercise the Express routes without a live database; they do not claim to be end-to-end tests.

The GitHub Actions workflow at `.github/workflows/ci.yml` runs for pushes to `main`/`master` and for pull requests. In a clean Ubuntu runner, it starts PostgreSQL 16, installs the lockfile dependencies, generates Prisma Client, applies the real migration to the PostgreSQL service, runs the API tests, and builds both apps.

**This is CI, not automatic deployment.** A green workflow verifies the change; it does not publish the app to a hosting provider. Deployment requires choosing a host and configuring production database credentials, JWT secret, CORS origin, and deployment credentials.

Latest local checks:

- `npm test` - **12 tests passed**.
- `npm run typecheck --workspace backend` - **passed**.
- `npm run build` - **backend and frontend builds passed**.
- `npm run db:generate --workspace backend` - **passed**.

## Security and production notes

- Use a private, randomly generated JWT secret and production PostgreSQL credentials managed by the host's secret store.
- Demo passwords and the local database password are examples only; never use them in production.
- Provision admin roles through an audited, trusted administrative process, not through public registration.
- Configure `CLIENT_ORIGIN` and `VITE_API_URL` for the production frontend and API domains.
- No payment provider or payment processing is implemented; booking records represent ticket reservations only.
- A local `npm audit` run reported dependency advisories. Review current audit output and resolve applicable advisories before production deployment; do not apply breaking major upgrades blindly.

## AI use and assessment transparency

GitHub Copilot, running in VS Code, assisted with scaffolding, implementation, tests, debugging, and documentation during this assessment. I reviewed changes and ran automated checks, and I am responsible for understanding and explaining the resulting code - especially the authorization rules, PostgreSQL transactions, and tests.

The assessment asks for the **complete, unedited AI conversation history** in a root `prompts/` folder. That export still needs to be added from the chat tool before final submission; this README is not a substitute for the original conversations. I will also capture genuine screenshots from the running app before submission.

## Project layout

```text
.
├── .github/workflows/ci.yml       # GitHub Actions verification pipeline
├── backend/
│   ├── prisma/                    # PostgreSQL schema, migrations, and demo seed
│   ├── src/                       # Express routes, auth, validation, and errors
│   └── tests/                     # Vitest and Supertest API tests
├── frontend/
│   └── src/                       # React application, API client, and styling
├── docker-compose.yml             # Optional local PostgreSQL service
└── README.md
```

## Next steps

- [ ] Add genuine screenshots of discovery, bookings, and admin workflows.
- [ ] Add the required original AI chat exports under `prompts/`.
- [ ] Review current dependency audit findings before deployment.
- [ ] Choose a hosting provider if a public demo is desired; this repository does not currently have a live deployment.
- [ ] Keep commits and the AI-use reflection faithful to the work actually performed.



