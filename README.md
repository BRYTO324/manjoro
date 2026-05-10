# Manjaro Platform

Manjaro is a multi-service tourism platform connecting travelers with guides, drivers, and accommodation providers across Africa, the Middle East, and Europe.

---

## What's in here

```
ject/
├── src/                          # User-facing Next.js frontend
│   ├── app/                      # Next.js App Router pages
│   │   ├── admin/                # Admin panel (served at /admin)
│   │   ├── dashboard/            # Traveler dashboard
│   │   ├── book/[id]/            # Booking wizard
│   │   ├── guide/dashboard/      # Guide partner dashboard
│   │   ├── driver/dashboard/     # Driver partner dashboard
│   │   ├── stay-provider/        # Stay provider dashboard
│   │   └── ...                   # All other user pages
│   ├── admin/                    # Admin panel source (views, components, api)
│   ├── components/               # Shared UI components
│   ├── contexts/                 # AuthContext (real JWT auth)
│   ├── lib/                      # API client (src/lib/api.js)
│   └── mockData.js               # Fallback mock data (used when API unavailable)
├── manjaro-backend/              # Node.js + TypeScript API (port 5000)
└── Manjaro-Admin-Panel-main/     # admin panel (legacy, port /admin)
```

---

## Architecture

All three parts of the platform are now unified:

| URL | What it is |
|-----|-----------|
| `http://localhost:3000` | User-facing frontend (travelers, guides, drivers, stay providers) |
| `http://localhost:3000/admin` | Admin panel (embedded — no separate server needed) |
| `http://localhost:5000/api/v1` | Backend REST API |
| `http://localhost:5000/api-docs` | Swagger documentation |

---

## Getting started

You need Docker Desktop, Node.js 20+, and npm.

### 1. Start the database and cache

Open Docker Desktop, then:

```bash
cd manjaro-backend
docker-compose up -d
```

This starts PostgreSQL on port 5433 and Redis on port 6380.

### 2. Set up the backend

```bash
cd manjaro-backend
npm install
npx prisma db push
npx ts-node -r tsconfig-paths/register prisma/seed.ts
npm run dev
```

The API runs at `http://localhost:5000`.

### 3. Start the frontend (user app + admin panel together)

```bash
cd ..
npm install
npm run dev
```

The frontend runs at `http://localhost:3000`.
The admin panel is at `http://localhost:3000/admin`.

---

## Logging in

### User frontend — `http://localhost:3000`

Click **Sign In** → **Continue with Email**:

| Role | Email | Password |
|------|-------|----------|
| Traveler | `traveler@demo.com` | `Demo@1234!` |
| Guide | `guide@demo.com` | `Demo@1234!` |
| Driver | `driver@demo.com` | `Demo@1234!` |
| Stay Provider | `stay@demo.com` | `Demo@1234!` |

> Google and Apple login require a configured Firebase project. Email/password works out of the box.

### Admin panel — `http://localhost:3000/admin`

| Role | Email | Password |
|------|-------|----------|
| Super Admin | `admin@manjaro.travel` | `Manjaro@Admin2024!` |

The admin login has a two-step flow: email/password, then a 6-digit OTP. In development, check the backend logs for the OTP code, or configure SendGrid to receive it by email.

---

## npm scripts

Run these from the root `ject/` directory:

| Command | What it does |
|---------|-------------|
| `npm run dev` | Start the user frontend + admin panel on port 3000 |
| `npm run dev:backend` | Start the backend only |
| `npm run build` | Build the frontend for production |

---

## What the platform does

### User frontend

- **Home** — search experiences, browse featured trips and guides
- **Search** — filter by type, price, location, activities
- **Guides** — browse verified local guides and agencies
- **Trip detail** — full experience info, activities, equipment, booking CTA
- **Booking wizard** — 4-step flow: dates → accommodation → ride → payment (escrow)
- **Traveler dashboard** — active trips, escrow management, dispute/review flow, wishlist, messages
- **Guide dashboard** — manage experiences, private requests, send offers, logistics
- **Driver dashboard** — toggle online/offline, accept/transfer rides, vehicle management
- **Stay provider dashboard** — manage rooms, reservations, availability calendar
- **Messages** — real-time chat with guides, drivers, and stay providers
- **Notifications** — booking updates, messages, security alerts
- **Emergency** — SOS panic alert with GPS coordinates
- **Support** — raise support tickets and disputes
- **Settings** — profile, password reset, localization

### Admin panel (`/admin`)

- **Dashboard** — live stats, revenue chart, recent alerts
- **User Management** — search, suspend, ban, fingerprint users
- **Staff Management** — onboard support officers, assign regions and modules
- **Driver / Guide / Stay Management** — KYC review, document verification, approval flow
- **Bookings** — full booking history with status tracking
- **Payments** — payout queue, release funds, handle failed transactions
- **Disputes** — adjudication with chat history, GPS logs, booking timeline
- **Emergency SOS** — real-time panic alert feed with GPS coordinates
- **Support Tickets** — incoming requests with chat interface
- **Broadcasts** — send email/SMS to all users, guides, drivers, or travelers
- **Compliance** — policy editor, ban management
- **Settings** — commission rates, service fees, escrow release timing

---

## API

Backend runs at `http://localhost:5000/api/v1`.

Swagger docs: `http://localhost:5000/api-docs`

Postman collection: `Manjaro-API-Collection.postman_collection.json` in the root.

---

## Tech stack

**Backend**
- Node.js + TypeScript + Express
- PostgreSQL with PostGIS
- Prisma ORM
- Redis + BullMQ (job queues)
- Socket.io (real-time)
- Argon2id password hashing
- JWT auth with refresh token rotation
- Backblaze B2 (file storage)
- SendGrid (email), Twilio (SMS)
- Thunes (payments)

**Frontend**
- Next.js 15 with App Router
- React 19
- Tailwind CSS v4
- Framer Motion
- Recharts (admin dashboard charts)
- Lucide icons

---

## Environment variables

Both projects have `.env.example` files. Copy to `.env` and fill in values.

**Root frontend** (`.env.local`):
```env
NEXT_PUBLIC_API_URL=http://localhost:5000/api/v1
```

**Backend** needs real credentials for SendGrid, Twilio, Thunes, Firebase, Backblaze, and Google Maps to use those features. Everything else works locally without them.

---

## Project structure (backend)

```
src/
├── modules/
│   ├── auth/          # Login, registration, OTP, token refresh
│   ├── admin/         # All admin operations
│   ├── bookings/      # Booking creation, escrow, payouts
│   ├── users/         # User profiles, wallets, KYC
│   ├── guides/        # Guide experiences and logistics
│   ├── drivers/       # Driver rides and availability
│   ├── stays/         # Accommodation rooms and reservations
│   ├── payments/      # Thunes webhook handling
│   ├── chat/          # Real-time messaging
│   ├── reviews/       # Ratings and replies
│   ├── safety/        # SOS/panic alerts
│   └── search/        # Geo-based experience and driver search
├── integrations/
│   ├── backblaze/     # File storage
│   ├── firebase/      # Social auth
│   ├── sendgrid/      # Email
│   ├── thunes/        # Payments
│   └── twilio/        # SMS
├── middleware/        # Auth, RBAC, validation, rate limiting, uploads
├── config/            # Database, Redis, logger, Swagger
└── utils/             # Response helpers, shared utilities
```

---

## Notes

- The escrow system holds funds until both parties confirm completion, then releases automatically after a configurable delay (default 24 hours). Disputes block the release.
- All financial math uses the Decimal library — no floating-point arithmetic on money.
- Wallet updates use optimistic locking to prevent race conditions on concurrent payouts.
- File uploads derive extensions from MIME type, not the filename the user provides.
- KYC documents use presigned URLs with a 1-hour expiry so they're never permanently public.
- The admin panel is embedded in the user frontend under `/admin` — no separate server needed.
- Google/Apple social login requires a configured Firebase project. Email/password works without it.
- Support tickets are stored in the database via `POST /users/me/tickets` and visible to admins in the admin panel.
- New bookings are auto-confirmed in development mode (no Thunes payment gateway needed).
- The Postman collection login script saves tokens automatically — re-import the collection after any updates to pick up fixes.

---

## Postman testing

Import `Manjaro-API-Collection.postman_collection.json` into Postman Desktop (not the web version — it can't reach localhost).

1. Run **🔐 Auth → Login** first — tokens save automatically
2. All other requests inherit the bearer token
3. Token expires in 15 minutes — run **Refresh Token** or Login again when it does

If requests return `401 No token provided` after login, manually set `accessToken` in the collection variables tab by pasting the token from the login response.

---

## Changelog

See [CHANGELOG.md](./CHANGELOG.md) for a full history of what's been built and changed.
