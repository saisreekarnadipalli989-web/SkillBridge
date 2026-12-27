# System Architecture

SkillBridge follows a clean **layered monolithic architecture** designed for readability, strict transaction boundaries, and clear separation of concerns.

## Architecture Diagram

```mermaid
flowchart LR
  subgraph Client["Frontend (React 18 + Vite)"]
    Pages["Pages & Components\n(Bootstrap 5 + Custom CSS)"]
    Ctx["AuthContext\n(JWT state)"]
    Api["api/client.js\n(fetch + Bearer token)"]
    SockClient["socket.io-client"]
  end

  subgraph Server["Backend (Node.js + Express 4)"]
    MW["Middleware\n(helmet, cors, rateLimit, auth, zod)"]
    Routes["routes/index.js"]
    Ctrl["controllers/apiController.js\n(HTTP I/O only)"]
    Svc["services/*\n(Business logic & TX boundaries)"]
    Repo["repositories/*\n(Parameterized SQL)"]
    SockSrv["socket.js\n(JWT handshake + room auth)"]
  end

  subgraph DB["Database (MySQL 8.0 InnoDB)"]
    Tables["13 Normalized Tables\n(FK, UNIQUE, CHECK, Indexes)"]
  end

  Pages --> Ctx --> Api
  Api -- "REST JSON (HTTPS in prod)" --> MW --> Routes --> Ctrl --> Svc --> Repo --> Tables
  SockClient -- "WebSocket / Polling + JWT" --> SockSrv --> Svc
```

## Component Responsibilities

| Layer | Directory | Responsibility |
| --- | --- | --- |
| Presentation | `client/src/pages/`, `client/src/components/` | Responsive UI, loading/error/empty/success states, client-side timezone rendering via `Intl.DateTimeFormat`. |
| API Client | `client/src/api/client.js` | Centralized `fetch` wrapper attaching `Authorization: Bearer <jwt>` and normalizing API errors. |
| Security & Validation Middleware | `server/src/middleware/` | `helmet` headers, origin-restricted `cors`, `express-rate-limit`, HS256 JWT verification (`requireAuth`), Zod input validation (`validate`), centralized error mapping (`errorHandler`). |
| Controllers | `server/src/controllers/apiController.js` | Translates HTTP requests into service calls and maps results to JSON + status codes. Zero SQL or business rules here. |
| Services | `server/src/services/` | Domain rules, state machines, authorization checks, deterministic matching heuristic, and MySQL transaction boundaries (`withTransaction`). |
| Repositories | `server/src/repositories/` | Pure parameterized SQL queries (`?` placeholders) via `mysql2/promise`. Accepts optional transaction connection `conn`. |
| Real-Time Gateway | `server/src/socket.js` | Authenticates every Socket.IO handshake with JWT, checks `conversation_members` before joining rooms, persists messages to MySQL before broadcasting. |
| Persistence | `server/migrations/*.sql` | InnoDB tables, foreign keys, composite primary keys, unique constraints, CHECK constraints, and composite indexes. |

## Request Lifecycle Example (`POST /api/sessions/:id/complete`)

1. Client sends `POST /api/sessions/42/complete` with `Authorization: Bearer <jwt>`.
2. `helmet` sets secure HTTP headers; `cors` validates origin; `apiRateLimiter` checks quota.
3. `requireAuth` verifies JWT signature & expiry and attaches `req.user = { id, email }`.
4. `sensitiveActionLimiter` applies stricter write-endpoint rate limiting.
5. `validate(idParamSchema, 'params')` parses `:id` as a positive integer.
6. `ctrl.completeSession` delegates to `sessionService.completeAndSettleSession(req.user.id, 42)`.
7. Service opens an InnoDB transaction via `withTransaction`.
8. Locks session row (`FOR UPDATE`), checks authorization and state (returns idempotently if already `COMPLETED`).
9. Locks both wallets in **ascending `user_id` order** (`FOR UPDATE`).
10. Verifies learner balance, runs conditional `UPDATE`s checking `affectedRows === 1`, inserts two immutable `wallet_transactions` rows with unique `idempotency_key` values.
11. `COMMIT` releases all locks atomically; any error triggers `ROLLBACK`.
12. Controller returns `200 OK` with `{ alreadyCompleted, session, settlement }`.

## Transaction Boundaries

| Operation | Transaction Scope | Lock Strategy |
| --- | --- | --- |
| User Registration | `INSERT users` + `INSERT wallets` + `INSERT wallet_transactions (OPENING_GRANT)` | Unique email constraint |
| Skill List Replace | `DELETE` + `INSERT` rows in `user_teaching_skills` or `user_learning_skills` | PK `(user_id, skill_id)` |
| Session Booking | Lock both `users` → check skill → locking overlap check → `INSERT sessions` | `users` ascending ID (`FOR UPDATE`) + locking `sessions` read |
| Session Accept | Non-locking meta read → lock both `users` → lock `sessions` → locking overlap check → `UPDATE sessions` | Strict `users -> sessions` order prevents AB-BA deadlock with booking |
| Session Complete | Lock `sessions` → lock both `wallets` → conditional `UPDATE`s → `INSERT` 2 ledger rows | `sessions` + ascending `wallets` (`FOR UPDATE`) + unique `idempotency_key` |
| Conversation Open | Find existing pair → create `conversations` + 2 `conversation_members` rows | Normalized pair `UNIQUE (user_a_id, user_b_id)` |
