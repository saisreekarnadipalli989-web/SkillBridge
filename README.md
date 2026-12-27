# SkillBridge

**SkillBridge** is a peer-to-peer time-credit skill exchange platform. Instead of paying money, members list skills they can teach and skills they want to learn, discover reciprocal matches ranked by a transparent heuristic, book conflict-free sessions, and settle time credits through an auditable double-entry wallet ledger in MySQL 8.0 InnoDB.

## Core Features

- **Authentication & Profiles:** Registration and login with `bcryptjs` password hashing, signed HS256 JWTs with expiry, Zod server-side validation, IANA timezone storage/display, and strict server-side identity derivation from `req.user.id`.
- **Normalized Skills Catalog:** Unique skills catalog linked through `user_teaching_skills` and `user_learning_skills` composite-key junction tables (never comma-separated strings).
- **Availability Management:** UTC-stored availability windows with half-open interval overlap validation (`existing_start < requested_end AND existing_end > requested_start`).
- **Reciprocal Matching Engine:** Matches users **only** when A teaches what B wants to learn **and** B teaches what A wants to learn. Scored deterministically out of 100 (`50` reciprocal skills + `25` availability overlap + `15` proficiency fit + `10` profile completeness), deduplicated via normalized `(minId, maxId)` pairs.
- **Session Lifecycle & Concurrency Protection:** Strict server-side state machine (`REQUESTED → ACCEPTED → COMPLETED`, `REQUESTED → REJECTED`, `REQUESTED/ACCEPTED → CANCELLED` subject to a 2-hour cutoff for accepted sessions). Protected by ascending `users` row locks (`SELECT ... FOR UPDATE`) followed by locking overlap checks in `sessions`.
- **Time-Credit Wallet & Immutable Ledger:** Atomic settlement on session completion inside a single InnoDB transaction using ascending wallet locks, conditional balance updates, `affectedRows === 1` checks, and unique `idempotency_key` constraints (`session:{id}:debit` / `session:{id}:credit`). Retried completions never double-charge.
- **Reviews & Reputation:** One review (1–5 stars) per participant per completed session, enforced by `UNIQUE (session_id, reviewer_id)`.
- **Real-Time Private Chat (Phase 11 Optional Enhancement):** Socket.IO messaging backed by MySQL (`conversations`, `conversation_members`, `messages`), JWT handshake verification, and server-side room membership checks.

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 18, JavaScript (ESM), React Router v7, Bootstrap 5, custom CSS, Vite 6, `socket.io-client` |
| Backend | Node.js (v18+), Express 4, REST API, `jsonwebtoken`, `bcryptjs`, `zod`, `helmet`, `express-rate-limit`, `cors`, `socket.io` |
| Database | MySQL 8.0+ (InnoDB, `utf8mb4_unicode_ci`), `mysql2/promise` with parameterized SQL |
| Testing | Node.js built-in test runner (`node --test`), `supertest`, `socket.io-client` |
| Local DB | Docker Compose (`mysql:8.0`) |

## Prerequisites

- **Node.js** v18 or higher (verified on v24.19.0)
- **npm** v9+
- **Docker** (recommended for MySQL 8.0) or a local MySQL 8.0+ server

## Quick Start

### 1. Clone and install dependencies

```bash
git clone https://github.com/saisreekarnadipalli989-web/SkillBridge.git
cd SkillBridge
npm run install:all
```

### 2. Configure environment variables

Copy `.env.example` into `server/.env` and update secrets before running in any non-local environment:

```bash
cp .env.example server/.env
```

Key variables in `server/.env`:
- `PORT` (default `5001`)
- `CLIENT_ORIGIN` (default `http://localhost:5173`)
- `DB_HOST`, `DB_PORT` (Docker Compose defaults to `3307` to avoid colliding with an existing local MySQL on `3306`), `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_TEST_NAME`
- `JWT_SECRET` (strong random string, at least 16–32 characters)
- `JWT_EXPIRES_IN` (default `24h`)
- `BCRYPT_SALT_ROUNDS` (default `10`)
- `INITIAL_CREDITS` (default `120` onboarding starter grant recorded in `wallet_transactions`)
- `CANCEL_CUTOFF_HOURS` (default `2`)

### 3. Start MySQL and run migrations + demo seed

```bash
docker compose --env-file server/.env up -d mysql
```

Create the test database once (optional, required for running automated tests):

```bash
docker exec skillbridge-mysql mysql -uroot -prootpass_dev_only -e \
  "CREATE DATABASE IF NOT EXISTS skillbridge_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; GRANT ALL PRIVILEGES ON skillbridge_test.* TO 'skillbridge_user'@'%'; FLUSH PRIVILEGES;"
```

Run migrations and seed demo data:

```bash
npm run db:migrate
npm run db:seed
```

### 4. Start backend and frontend

Terminal 1 (API + Socket.IO):
```bash
npm run dev:server
```

Terminal 2 (React + Vite):
```bash
npm run dev:client
```

Open `http://localhost:5173` in your browser.

### 5. Run automated tests

```bash
npm test
```

Verified result: **9 / 9 test groups passing** (auth/JWT, skills, availability, reciprocal matching, lifecycle/overlaps, true concurrent double-booking, atomic wallet settlement/idempotency/rollback, reviews, SQLi/IDOR/Socket.IO).

## Demo Accounts (DEMO DATA ONLY)

Seeded by `npm run db:seed` — **never use in production**:

| User | Email | Password | Teaches | Wants to Learn |
| --- | --- | --- | --- | --- |
| Aarav Patel | `aarav@demo.skillbridge.local` | `DemoPassword123!` | Python, SQL & MySQL, Docker | React, UI/UX Design |
| Maya Chen | `maya@demo.skillbridge.local` | `DemoPassword123!` | React, UI/UX Design, Git & GitHub | Python, SQL & MySQL |
| Rohan Nair | `rohan@demo.skillbridge.local` | `DemoPassword123!` | DSA, System Design | Node.js, Spanish |
| Sofia Alvarez | `sofia@demo.skillbridge.local` | `DemoPassword123!` | Node.js, Spanish | System Design, DSA |
| Daniel Brooks | `daniel@demo.skillbridge.local` | `DemoPassword123!` | Excel & Analytics, Public Speaking | Python, Git & GitHub |

## Documentation Map

- [docs/architecture.md](docs/architecture.md) — System architecture, layered responsibilities, request lifecycle, and transaction boundaries
- [docs/erd.md](docs/erd.md) — Mermaid ER diagram with PK/FK/UK/CHECK and cardinalities
- [docs/database-design.md](docs/database-design.md) — Tables, constraints, indexes, and normalization decisions
- [docs/api-spec.md](docs/api-spec.md) — Complete REST & Socket.IO API contract
- [docs/interview-guide.md](docs/interview-guide.md) — Module walkthrough, 30+ interview Q&As, and 10+ tricky scenarios
- `SkillBridge_Complete_Guide.pdf` — Complete visual study & interview guide with diagrams and "Why this, why not X?" comparisons

## Known Limitations & Honest Gaps

- **No escrow reservation at acceptance:** Credits move only when a session transitions to `COMPLETED`. A learner can book two sessions exceeding their balance, and the second settlement will fail with `409 INSUFFICIENT_CREDITS` until they earn more credits.
- **Single-participant completion:** Currently either participant can mark an `ACCEPTED` session `COMPLETED`. Production marketplaces should add two-party confirmation or a short dispute window.
- **Per-user row lock contention:** Booking locks the two `users` rows in ascending ID order. This is strongly consistent and deadlock-safe for MVP scale, but a very high-traffic mentor would benefit from a bucketed `user_time_slots` lock table.
- **Refresh tokens / revocation:** JWTs are stateless (`24h` expiry). Immediate logout revocation would require a Redis denylist or short-lived access tokens + HttpOnly refresh cookies.
- **Optional extras not added:** `Chart.js` dashboard visualizations and `Cloudinary` avatar uploads were intentionally deferred so zero fabricated analytics appear and the MVP remains focused.
- **Production deployment:** Enable HTTPS, set `NODE_ENV=production`, configure MySQL TLS (`ssl`) instead of `allowPublicKeyRetrieval`, rotate `JWT_SECRET`, and run behind a reverse proxy.
