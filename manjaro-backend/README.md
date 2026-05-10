# 🌍 Manjaro Backend API

Production-ready backend for the **Manjaro** multi-service tourism platform — combining guide booking, ride booking, accommodation, real-time chat, emergency safety, and escrow-based payments in one cohesive system.

---

## Table of Contents

- [Tech Stack](#tech-stack)
- [Architecture Overview](#architecture-overview)
- [Prerequisites](#prerequisites)
- [Quick Start](#quick-start)
- [Environment Variables](#environment-variables)
- [Database Setup](#database-setup)
- [API Documentation](#api-documentation)
- [Project Structure](#project-structure)
- [Core Business Logic](#core-business-logic)
- [WebSocket Events](#websocket-events)
- [Background Workers](#background-workers)
- [Deployment](#deployment)
- [Third-Party Integrations](#third-party-integrations)

---

## Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js 20 + TypeScript |
| Framework | Express.js |
| ORM | Prisma 5 |
| Database | PostgreSQL 16 + PostGIS |
| Cache / Queues | Redis 7 + ioredis |
| Job Queue | BullMQ |
| Real-time | Socket.io 4 |
| Auth | JWT + Firebase Auth (social) |
| Payments | Thunes |
| Storage | Backblaze B2 (S3-compatible) |
| Email | SendGrid |
| SMS | Twilio |
| Maps | Google Maps Distance Matrix API |
| Docs | Swagger / OpenAPI 3.0 |

---

## Architecture Overview

```
Client (Web / Mobile)
    │
    ├── REST API  (/api/v1/*)     → Express Routes → Controllers → Services → Prisma
    │
    └── WebSocket (/socket.io)   → Socket.io → Socket Handlers → Redis pub/sub

Background:
    BullMQ Workers ←→ Redis Queues
      • email.worker      — SendGrid transactional emails
      • checkout.worker   — Auto-checkout expired stays
      • offerExpiry.worker — Expire guide private-booking offers

Storage:
    PostgreSQL (Prisma)   → all transactional data
    Redis                 → sessions, rate limits, driver geo-index, cache
    Backblaze B2          → files (avatars, KYC docs, experience media)
```

---

## Prerequisites

- Node.js ≥ 20
- PostgreSQL 16 with PostGIS extension (`postgis/postgis:16-3.4-alpine` Docker image)
- Redis 7+
- All third-party API keys (see [Environment Variables](#environment-variables))

---

## Quick Start

### With Docker (recommended)

```bash
# 1. Clone
git clone https://github.com/yourorg/manjaro-backend.git
cd manjaro-backend

# 2. Copy env template and fill in values
cp .env.example .env

# 3. Start Postgres + Redis + API
docker compose up --build

# 4. In a separate terminal — run migrations + seed
docker compose exec api npx prisma migrate deploy
docker compose exec api npm run db:seed
```

The API will be available at **http://localhost:5000**

### Without Docker

```bash
# Install dependencies
npm install

# Set up env
cp .env.example .env   # then fill in all values

# Generate Prisma client
npm run db:generate

# Run migrations
npm run db:migrate:dev

# Seed database
npm run db:seed

# Start dev server (with hot reload)
npm run dev
```

---

## Environment Variables

See [`.env.example`](./.env.example) for the full list. Key variables:

| Variable | Description |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `REDIS_HOST` / `REDIS_PORT` / `REDIS_PASSWORD` | Redis connection |
| `JWT_ACCESS_SECRET` | JWT signing secret (access tokens) |
| `JWT_REFRESH_SECRET` | JWT signing secret (refresh tokens) |
| `FIREBASE_PROJECT_ID` | Firebase project for social auth |
| `SENDGRID_API_KEY` | SendGrid for transactional email |
| `TWILIO_ACCOUNT_SID` / `TWILIO_AUTH_TOKEN` | Twilio SMS |
| `THUNES_API_KEY` / `THUNES_API_SECRET` | Thunes payment gateway |
| `B2_KEY_ID` / `B2_APPLICATION_KEY` / `B2_BUCKET_NAME` | Backblaze B2 storage |
| `GOOGLE_MAPS_API_KEY` | Google Maps Distance Matrix |
| `ALLOWED_ORIGINS` | Comma-separated CORS origins |

---

## Database Setup

```bash
# Create/apply all migrations
npm run db:migrate:dev     # development
npm run db:migrate         # production (deploy only)

# Open Prisma Studio (GUI)
npm run db:studio

# Re-seed
npm run db:seed
```

The schema uses **PostGIS** for spatial queries (nearby experiences, stays, drivers). If PostGIS is unavailable, services fall back to a bounding-box Haversine approximation automatically.

---

## API Documentation

Interactive Swagger docs are served at:

```
http://localhost:5000/api-docs
```

JSON spec: `http://localhost:5000/api-docs.json`

### Base URL

```
http://localhost:5000/api/v1
```

### Authentication

All protected endpoints require:

```
Authorization: Bearer <JWT_ACCESS_TOKEN>
```

Obtain tokens via `POST /api/v1/auth/login`.

---

## Project Structure

```
manjaro-backend/
├── prisma/
│   ├── schema.prisma           # Full database schema
│   └── seed.ts                 # Seed: super admin + platform settings
│
├── src/
│   ├── app.ts                  # Express app factory
│   ├── server.ts               # HTTP server + Socket.io bootstrap
│   │
│   ├── config/
│   │   ├── database.ts         # Prisma singleton
│   │   ├── env.ts              # Zod-validated env
│   │   ├── logger.ts           # Winston logger
│   │   ├── redis.ts            # Redis clients + BullMQ connection
│   │   └── swagger.ts          # OpenAPI spec + swagger-ui
│   │
│   ├── integrations/
│   │   ├── backblaze/          # S3-compatible file storage
│   │   ├── firebase/           # Social auth (Google, Apple)
│   │   ├── googlemaps/         # Geocoding + distance matrix + ride pricing
│   │   ├── sendgrid/           # Transactional email
│   │   ├── thunes/             # Payments & cross-border payouts
│   │   └── twilio/             # SMS + panic broadcast
│   │
│   ├── middleware/
│   │   ├── auth.middleware.ts   # JWT verify + session cache + blacklist
│   │   ├── rbac.middleware.ts   # Role-based access control
│   │   ├── error.middleware.ts  # Global error handler + AppError classes
│   │   ├── upload.middleware.ts # Multer + Backblaze persist helpers
│   │   ├── validate.middleware.ts # Zod schema validation
│   │   └── rateLimiter.middleware.ts # Per-route rate limiters
│   │
│   ├── modules/
│   │   ├── admin/              # Admin panel: staff, KYC, disputes, broadcasts
│   │   ├── auth/               # Login, register, refresh, reset password
│   │   ├── bookings/           # Bundle booking, escrow, private trips
│   │   ├── chat/               # REST messaging + room management
│   │   ├── drivers/            # Visibility, ride accept/transfer/status
│   │   ├── guides/             # Experience CRUD, offers, logistics, broadcasts
│   │   ├── payments/           # Thunes webhook handler
│   │   ├── reviews/            # Create/reply reviews with booking verification
│   │   ├── safety/             # Panic alert protocol + SOS tracking
│   │   ├── search/             # PostGIS spatial search (experiences/stays/drivers)
│   │   ├── stays/              # Room management + auto-checkout
│   │   └── users/              # Profile, avatar, wallet, notifications
│   │
│   ├── sockets/
│   │   ├── index.ts            # Socket.io init + JWT auth + room setup
│   │   ├── chat.socket.ts      # Real-time chat events
│   │   ├── location.socket.ts  # Driver GPS tracking
│   │   └── notification.socket.ts # Push notifications
│   │
│   ├── types/
│   │   └── index.ts            # Shared types, enums, interfaces
│   │
│   ├── utils/
│   │   └── response.util.ts    # sendSuccess / sendError / pagination helpers
│   │
│   └── workers/
│       ├── index.ts            # Worker registry
│       ├── email.worker.ts     # Email job consumer
│       ├── checkout.worker.ts  # Stay auto-checkout
│       └── offerExpiry.worker.ts # Private booking offer expiry
│
├── docker/
│   └── postgres/init.sql       # PostGIS extension bootstrap
│
├── Dockerfile                  # Multi-stage production build
├── docker-compose.yml          # Local dev stack
├── .env.example                # Environment template
└── tsconfig.json
```

---

## Core Business Logic

### Multi-Leg Bundle Booking

A single checkout can include:

1. **Experience** — Fixed price from the guide's listing
2. **Accommodation** — Multiple rooms from multiple providers, each with their own per-night pricing
3. **Rides** — Multiple drivers, each priced by:
   - `distance = driver_home → pickup + pickup → dropoff + dropoff → driver_home`
   - `ride_price = total_distance × driver_price_per_km`
   - `× 2` if round-trip selected

**Total = Experience Price + Σ(rooms × nights × price) + Σ(ride prices) + Platform Fee**

All service reservations are created atomically — if any item is unavailable the entire transaction rolls back.

### Escrow Flow

```
Booking Created
    → Payment confirmed (Thunes webhook)
    → Funds held in platform escrow
    → Services delivered
    → Partner marks service complete
    → Traveler confirms (or 24h auto-confirms)
    → Dispute window opens (24h)
    → No dispute? → BullMQ job auto-releases to partner wallet
    → Dispute raised? → Escrow locked → Admin mediates → Winner decided
    → Payout requested → Thunes outbound transfer
```

### Panic / SOS Protocol

When a traveler triggers a panic alert:

1. Reverse-geocodes current location (Google Maps)
2. Fetches guide's `emergencyProviders` from the active booking
3. Locks escrow until SOS is resolved
4. Fires parallel Twilio SMS to all emergency contacts
5. Emits `panic:alert` WebSocket event to admin dashboard room
6. Creates a `PanicAlert` DB record with GPS coordinates and notified contacts

### Global Compliance Hard-Ban

When a user is banned:
- SHA-256 hash of email, device ID, and payment fingerprint stored in `blacklist_entries`
- All active JWT sessions invalidated in Redis
- Checked at registration to prevent account re-creation

---

## WebSocket Events

Connect to `ws://localhost:5000` with a `Bearer <token>` in the `auth` handshake option.

| Event | Direction | Description |
|---|---|---|
| `join:room` | Client → Server | Join a chat room |
| `message:new` | Bidirectional | Send / receive chat message |
| `message:read` | Client → Server | Mark messages as read |
| `typing` | Client → Server | Typing indicator |
| `driver:location` | Client → Server | Driver GPS update (throttled) |
| `driver:online` | Client → Server | Driver goes online |
| `driver:offline` | Client → Server | Driver goes offline |
| `notification:new` | Server → Client | Real-time notification push |
| `booking:update` | Server → Client | Booking status change |
| `panic:alert` | Server → Admin | SOS triggered |
| `sos:location` | Server → Admin | Live SOS location update |
| `sos:resolved` | Server → Client | SOS resolved |

---

## Background Workers

| Worker | Queue | Trigger |
|---|---|---|
| `email.worker` | `email` | Any service calling `emailQueue.add(...)` |
| `checkout.worker` | `stay-checkout` | Delayed job scheduled at reservation creation |
| `offerExpiry.worker` | `offer-expiry` | Delayed job scheduled when guide sends offer |
| *(escrow)* | `escrow-release` | Delayed job scheduled 24h after trip completion |

Queue monitor (dev): **http://localhost:5000/admin/queues**

---

## Deployment

### Environment

```bash
NODE_ENV=production
```

### Build

```bash
npm run build       # compiles TypeScript → dist/
```

### Run migrations in CI/CD

```bash
npx prisma migrate deploy
```

### Production Docker

```bash
docker build -t manjaro-backend:latest .
docker run -d \
  --env-file .env.production \
  -p 5000:5000 \
  manjaro-backend:latest
```

---

## Third-Party Integrations

| Service | Purpose | Docs |
|---|---|---|
| [Thunes](https://thunes.com) | Cross-border payments & payouts | [Thunes API](https://developers.thunes.com) |
| [Backblaze B2](https://www.backblaze.com/b2/) | Cloud file storage (S3-compatible) | [B2 API](https://www.backblaze.com/apidocs/) |
| [SendGrid](https://sendgrid.com) | Transactional email | [SG API](https://docs.sendgrid.com/api-reference) |
| [Twilio](https://www.twilio.com) | SMS + voice (panic alerts) | [Twilio API](https://www.twilio.com/docs) |
| [Google Maps](https://developers.google.com/maps) | Geocoding + distance matrix | [Maps API](https://developers.google.com/maps/documentation) |
| [Firebase Auth](https://firebase.google.com/docs/auth) | Google / Apple social login | [Firebase Docs](https://firebase.google.com/docs/auth/admin) |

---

## License

MIT © Manjaro Travel Technologies
