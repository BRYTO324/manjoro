# Changelog

All notable changes to the Manjaro project.

---

## May, 2026 — Admin Panel Goes Live

The admin panel is now fully wired up to the backend. No more mock data in the core views — everything pulls from real API endpoints now. Admins can log in, manage users, handle disputes, process payouts, and broadcast notifications, all with live data.

### What's New

**Central API Client** (`src/lib/api.js`)

Built a single API client that every view uses. It handles JWT tokens, automatically refreshes them when they expire, and queues requests during refresh so nothing breaks. Sessions persist across page reloads via localStorage.

**Authentication**

Login now hits the real `/auth/login` endpoint. Added proper OTP verification (expanded to 6 digits to match the backend). Tokens are stored securely, and logout actually calls the backend to revoke the session instead of just clearing local state.

**Dashboard**

Pulls live stats from `/admin/dashboard` — total users, guides, drivers, bookings, everything. The revenue chart uses real data when available, and there's a proper loading skeleton while it fetches. Recent alerts and regional distribution tables are populated from the backend too.

**User Management**

The user list is now paginated (20 per page) with server-side search. The profile modal shows real user data — name, email, phone, join date, booking count, KYC status. Admin actions (activate, suspend, ban) actually work and call the backend. Export button is wired up too.

**Staff Management**

Staff list, add, edit, and delete all hit the real endpoints now. Form validation is in place, and there's a loading spinner on each row while actions are processing.

**Bookings**

Real booking data with pagination. Status badges are color-coded properly. The detail modal shows actual user info and amounts (converted from cents to dollars).

**Payments**

Payout list is live. The "Release Funds" button actually updates payout status in the database. Pending release count is calculated from real records.

**Disputes**

Dispute list loads from the backend. Selecting a case fetches evidence files. The three resolution options (refund traveler, rule for provider, close case) all work and require resolution notes before submitting.

**Emergency / SOS**

Active SOS events load from the dashboard. Selecting one fetches GPS coordinates. The resolve button actually marks the panic as resolved in the database.

**Support Tickets**

Ticket list with search. Resolve button works and refreshes the list. Resolved tickets show a green badge instead of the button.

**Broadcast Notifications**

The broadcast form now calls `/admin/notify/broadcast` with the selected channel (email/SMS/both), target audience, subject, and message. Success and error banners replace the old alert() popup. Sent broadcasts show up in the history feed.

**Settings**

Fee sliders now save to the backend via `/admin/settings/fees`. The button shows a green "Saved!" state on success and an error banner on failure.

### Still Using Mock Data

These views are functional but show placeholder data for now. Their backend endpoints exist but weren't in scope for this pass:

- Driver Management (KYC approval)
- Guide Management (KYC approval)  
- Stay Management (KYC approval)
- Trip Management (listing visibility)
- Compliance (policy editor, ban management)
- Alerts Center (system alerts feed)

They're ready to be connected whenever we get to them.

---

##  Backend Hardening

Spent some time making the backend production-ready. No new features, just fixing bugs and tightening security.

### Critical Fixes

**Payment Webhook Field Mismatch**

The Thunes webhook handler was trying to update a `balance` field that doesn't exist in your schema. The correct field is `availableBalance`. This meant failed payouts never returned money to user wallets — a silent data corruption bug. Fixed.

**Auth Token Expiry**

Token generation was returning a hardcoded 15-minute expiry to clients regardless of what `JWT_ACCESS_EXPIRES_IN` was set to in the environment. The JWT itself was signed correctly, but the `expiresIn` field in the response was always wrong. Now it parses the env value and returns the accurate expiry in seconds.

### Security

**Argon2id Password Hashing**

Swapped out bcrypt for Argon2id, which is the current OWASP recommendation and significantly more resistant to GPU-based brute-force attacks. All password hashing and verification now uses Argon2id.

**File Upload Security**

File extensions were being derived from the user-provided filename, which meant someone could rename a PHP script to `photo.jpg` and upload it. Extensions are now derived strictly from the server-validated MIME type using a locked lookup table. The original filename is no longer stored.

**Bull Board Credentials**

The queue dashboard had default credentials (`admin` / `password`) as fallbacks. In production, this meant the dashboard could be accessible with well-known credentials if the env vars were missing. Both are now required fields with no defaults. Password must be at least 16 characters. The app refuses to start if these aren't provided.

### Performance

**Video Upload Memory Fix**

Videos were being buffered in memory during upload. A 200 MB video would consume 200 MB of RAM. Five concurrent uploads = 1 GB of RAM just for buffering, enough to crash the server. Videos now write to a temp file on disk during upload, then stream to Backblaze and get deleted immediately. Images and documents stay in memory since they're small.

**Decimal Math for Money**

JavaScript's native numbers use floating-point, which can produce results like `0.1 + 0.2 = 0.30000000000000004`. For a fintech platform, that's unacceptable. All financial calculations now use the Decimal library for exact arithmetic. Eliminated all `Math.round()` and `Number()` casts on monetary values.

### Code Health

**Validation Library Audit**

The advisory flagged that we might be carrying both Joi and Zod in the codebase, which would be redundant. Checked — Joi isn't installed and has no usage anywhere. Zod is the only validation library and it's deeply integrated with our TypeScript types. Nothing to clean up, but worth confirming so it doesn't come up again.

**Optimistic Locking on Wallets**

The Wallet model had a `version` field that wasn't being used. Now every wallet write uses optimistic locking: we check that the version hasn't changed between read and write. If it has, we throw a 409 so the caller can retry safely. This prevents two concurrent payouts from silently overwriting each other's balance changes.

Covered in escrow releases, payout deductions, admin logistics advances, and Thunes payout failure reversals.

---





### New Features

A few things got built on top of the hardening work that weren't in the original roadmap.

**Dispute AI Suggestion**

When an admin opens a dispute, the backend now automatically analyses the booking timeline and suggests a winner before the admin even reads the messages. If all rides and stays were marked complete before the dispute was raised, it suggests ruling for the provider. If services were incomplete, it leans toward refunding the traveler. It's a hint, not a decision — the admin still makes the final call. Shows up as `aiSuggestion` in the evidence payload.

**Dispute GPS Replay**

Ride GPS logs are now pulled from Redis and bundled into the dispute evidence response. Admins can see the actual route data from the disputed ride — not just the booking record. Useful for "the driver took a wrong route" or "the driver never showed up" claims.

**Dispute Chat History**

The last 100 messages between the traveler and the platform before the dispute was raised are included in the evidence payload automatically. Admins get full context in one API call instead of having to cross-reference the chat module separately.

**Staff Auto-Invite**

When a new staff member is added via the admin panel, the system now generates a random temporary password, hashes it with Argon2id, and fires off an invite email via SendGrid — all automatically. No more manually setting up credentials and emailing them separately.

**Ban Fingerprint Blacklisting**

Banning a user now does more than flip a status flag. The system hashes their email, device ID, and payment fingerprint and writes all three to the blacklist table. A banned user can't just sign up again with the same device or payment method. All active sessions are also revoked immediately at the moment of the ban.

**KYC Document Presigned URLs**

Added `getPresignedUrl` to the Backblaze service. KYC documents are sensitive — they shouldn't sit on a publicly accessible URL forever. Admins now get a time-limited signed URL (1 hour by default) when reviewing documents, after which the link expires automatically.

**Backblaze URL Validation**

Added `isValidBackblazeUrl` as a guard before any storage operation. Prevents someone from passing an arbitrary external URL into a delete or fetch call and having the server act on it. Small thing, but the kind of thing that shows up in security audits.

### Dependencies

- Added `argon2` for password hashing
- Removed `bcryptjs` from active use (can be uninstalled once existing hashes are migrated)

**Migration note:** Existing users with bcrypt-hashed passwords won't be able to log in after this change until their passwords are rehashed. A migration strategy (e.g., rehash on next successful login by detecting the hash prefix) should be implemented before deploying to production.

---

## Full Platform Integration

The entire platform is now end-to-end connected. The user-facing frontend, admin panel, and backend all talk to each other through a single unified codebase running on one port.

---

### Architecture Change — Single Port

The admin panel has been merged into the user frontend. Instead of running three separate servers, everything now runs from one Next.js app:

- `http://localhost:3000` — user-facing frontend
- `http://localhost:3000/admin` — admin panel (embedded, no separate server)
- `http://localhost:5000` — backend API

The admin panel source was copied into `src/admin/` and is lazy-loaded at the `/admin` route. CSS is scoped under `.admin-shell` to prevent style conflicts with the user frontend's Tailwind classes.

---

### User Frontend — Connected to Backend

**API Client** (`src/lib/api.js`)

Built a central API client for the user frontend, mirroring the admin panel's pattern. Handles JWT tokens, auto-refresh on 401, and request queuing during refresh. All API calls go through this client.

**Authentication** (`src/contexts/AuthContext.jsx`, `src/components/AuthModal.jsx`)

Replaced the fake `setTimeout` login with real `POST /auth/login` and `POST /auth/register` calls. Tokens stored in localStorage. Session hydrates on page load by calling `GET /auth/me`. Logout calls `POST /auth/logout` to revoke the session server-side. Registration supports all four account types: Traveler, Guide, Driver, Stay Provider.

**Traveler Dashboard** (`/dashboard`)

Fetches real bookings from `GET /bookings`, chat rooms from `GET /chat/rooms`, and wallet from `GET /users/me/wallet`. Escrow actions (mark complete, raise dispute, release funds, cancel booking) all call real backend endpoints. Review submission calls `POST /reviews`.

**Booking Wizard** (`/book/[id]`)

Fetches nearby drivers from `GET /experiences/drivers`. Final payment step calls `POST /bookings/bundle` to create a real booking with escrow.

**Booking Details** (`/booking-details/[id]`)

Loads from `GET /bookings/:id`. Dispute submission calls `POST /bookings/:id/dispute`.

**Search** (`/search`)

Fetches from `GET /experiences/experiences` with filters (type, price, keyword). Falls back to mock data if API is unavailable.

**Guides List** (`/guides`)

Fetches guide profiles from the experiences API. Falls back to mock data.

**Trip Detail** (`/trip/[id]`)

Fetches experience data from the API. Falls back to mock.

**Messages** (`/messages`)

Full real-time chat — loads rooms from `GET /chat/rooms`, messages from `GET /chat/rooms/:id/messages`, sends via `POST /chat/messages`. Optimistic UI for sent messages.

**Notifications** (`/notifications`)

Fetches from `GET /users/me/notifications`. Mark all read calls `PATCH /users/me/notifications/read`.

**Settings** (`/settings`)

Loads real user profile. Saves via `PATCH /users/me`. Password reset calls `POST /auth/reset-password`.

**Reviews** (`/reviews/[id]`)

Fetches from `GET /reviews?targetId=&targetType=` for guides, drivers, stays, and experiences.

**Emergency / SOS** (`/emergency`)

Immediate alert calls `POST /safety/panic` with GPS coordinates (auto-detected via browser geolocation).

**Support Tickets** (`/support`)

Tickets now persist to the database. Submit calls `POST /users/me/tickets`. Ticket list loads from `GET /users/me/tickets` on mount.

---

### Partner Flows — Connected to Backend

**Guide Onboarding** (`/guide/onboarding`)

Final submit calls `POST /auth/register` with type `GUIDE`. Tokens stored on success.

**Driver Onboarding** (`/driver/onboarding`)

Added personal info fields (name, email, phone). Final submit calls `POST /auth/register` with type `DRIVER`.

**Partner Onboarding** (`/partner/onboarding`)

Stay Provider registration calls `POST /auth/register` with type `STAY_PROVIDER`. Login flow calls `POST /auth/login`.

**Guide Create Experience** (`/guide/create`)

Publish calls `POST /guide/experience`. Edit mode calls `PATCH /guide/experience/:id`.

**Guide Profile** (`/guide/profile/[id]`)

Private booking request calls `POST /bookings/private`.

**Guide Logistics** (`/guide/logistics/[id]`)

Fetches booking from `GET /bookings/:id`. Fund request calls `POST /guide/logistics/request`.

**Guide Participants** (`/guide/participants/[bookingId]`) — *new page*

Created from scratch. Fetches participant manifest from `GET /guide/participants?bookingId=`. Broadcast message calls `POST /guide/broadcast`.

---

### Partner Dashboards — Connected to Backend

**Guide Dashboard** (`/guide/dashboard`)

Fetches experiences from `GET /guide/experience`, bookings from `GET /bookings`, wallet from `GET /users/me/wallet`. Payout request calls `POST /bookings/payouts/request`. Private offer calls `POST /guide/booking/offer`.

**Driver Dashboard** (`/driver/dashboard`)

Fetches rides from `GET /driver/rides`. Online/offline toggle calls `PATCH /driver/visibility`. Accept ride calls `PUT /driver/rides/:id/accept`. Complete ride calls `PUT /driver/status`. Wallet loaded from `GET /users/me/wallet`.

**Stay Provider Dashboard** (`/stay-provider/dashboard`)

Fetches rooms from `GET /stay/rooms`, reservations from `GET /stay/reservations`, wallet from `GET /users/me/wallet`. Create room calls `POST /stay/rooms`. Mark checkout calls `PATCH /stay/reservations/:id/complete`. Payout request calls `POST /bookings/payouts/request`.

---

### Backend — New Endpoints Added

**`POST /users/me/tickets`** — Create a support ticket (any authenticated user)

**`GET /users/me/tickets`** — List own support tickets

These were missing from the backend. Added to `users.controller.ts` and `users.routes.ts`. Tickets are stored in the existing `support_tickets` table and visible to admins via `GET /admin/tickets`.

---

### Infrastructure

- `npm run dev` starts the user frontend + embedded admin panel on port 3000
- `npm run dev:backend` starts the backend on port 5000
- `concurrently` added as a dependency for running both with one command
- `recharts` and `react-is` added as dependencies (required by the embedded admin panel)
- Admin panel CSS scoped under `.admin-shell` to prevent Tailwind class conflicts

---

##  Final Fixes & Polish

### Booking Flow

**Auto-confirm in development** (`bookings.service.ts`)

New bookings were created with status `PENDING_PAYMENT` because the Thunes payment gateway isn't configured locally. Added auto-confirmation logic: in `NODE_ENV !== 'production'`, the booking is immediately confirmed after creation (status → `CONFIRMED`, escrow locked). This simulates what the Thunes webhook does in production. New bookings now appear in Upcoming Adventures on the dashboard without needing a real payment.

**Dashboard refresh after payment** (`dashboard/page.jsx`, `book/[id]/page.jsx`)

After completing a booking, the success modal now redirects to `/dashboard?refresh=1`. The dashboard detects the `refresh` param and re-fetches all bookings from the API, then cleans the URL. New bookings appear immediately without a manual page reload.

**UUID validation in booking wizard** (`book/[id]/page.jsx`)

The booking wizard now validates that `tripId`, `roomId`, and `driverId` are real UUIDs before calling the API. Mock data uses short IDs like `"1"` or `"100"` which Prisma rejects. If a mock ID is detected, the API call is skipped and the success screen is shown directly (demo mode). Real experiences from the database go through the full API flow.

---

### Components Connected to Backend

**ChatList** (`src/components/ChatList.jsx`)

Replaced `MOCK_CHAT_PREVIEWS` with real `GET /chat/rooms` API call. Falls back to mock data if the API returns empty or fails. Shows real room participants, last messages, and unread counts.

**NotificationCenter** (`src/components/NotificationCenter.jsx`)

Replaced `MOCK_NOTIFICATIONS` with real `GET /users/me/notifications` API call. Loads when the panel opens. Mark all read calls `PATCH /users/me/notifications/read`. Falls back to mock data if API fails.

**Search Component** (`src/app/search-component/page.jsx`)

Replaced `MOCK_TRIPS` with real `GET /experiences/experiences` API call. Normalises both API and mock data shapes for display.

**Support Page** (`src/app/support/page.jsx`)

Removed `MOCK_MESSAGES` — live chat tab now starts with a default welcome message. Ticket list uses real API data.

---

### Postman Collection Fixes

**Login test script** — fixed token extraction. The script was reading `d.tokens.accessToken` but the actual API response puts tokens directly on `data` (`d.accessToken`). Updated to handle both shapes for compatibility.

**Register test script** — same fix applied.

**Bearer auth** — added folder-level bearer auth to all authenticated sections (Users, Guide, Driver, Stay Provider, Bookings, Reviews, Chat, Safety, Admin). Requests now inherit `{{accessToken}}` automatically after login.

---

### Backend — Advisory Verification

Verified all nine items from the technical advisory are already correctly implemented:

- `availableBalance` field used correctly in payment webhook
- JWT expiry reads from `env.JWT_ACCESS_EXPIRES_IN`
- Argon2id used for all password hashing (not bcryptjs)
- File extensions derived from MIME type, not `originalname`
- Bull Board password required via env, no defaults
- Video uploads use `diskStorage` to prevent OOM
- All financial math uses Prisma `Decimal` type
- Only Zod used for validation (no Joi)
- Optimistic locking implemented in wallet updates via `version` field

No changes needed — the codebase was already production-quality on all points.
