# API Specification

Base URL: `http://localhost:5001/api`

All responses share a consistent envelope:
- Success: `{ "success": true, "data": ... }`
- Error: `{ "success": false, "error": { "code": "...", "message": "...", "details": [...] } }`

Authenticated routes require: `Authorization: Bearer <JWT>`.

## Health

- `GET /health` (public) → `200 { status: "ok", database: "connected", utcNow }` or `503`

## Auth

| Method | Path | Auth | Body | Status Codes |
| --- | --- | --- | --- | --- |
| POST | `/auth/register` | Public | `{ name, email, password (min 8), timezone? }` | `201`, `400`, `409` (`EMAIL_ALREADY_EXISTS`), `429` |
| POST | `/auth/login` | Public | `{ email, password }` | `200`, `400`, `401` (`INVALID_CREDENTIALS`), `429` |

## Profile & Dashboard

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/users/me` | JWT | Returns profile, teachingSkills, learningSkills, ratingSummary |
| PATCH | `/users/me` | JWT | `{ name?, headline?, bio?, timezone?, avatarUrl? }` — ignores any browser-sent `user_id` |
| GET | `/dashboard` | JWT | Wallet, ratingSummary, top 4 matches, pending/upcoming/completed sessions, recent 6 wallet txs |

## Skills

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/skills?category=` | Public | Lists skills catalog (parameterized filter) |
| PUT | `/users/me/teaching-skills` | JWT | `{ skills: [{ skillId, proficiencyLevel, notes? }] }` — rejects duplicate `skillId` (`400`) |
| PUT | `/users/me/learning-skills` | JWT | `{ skills: [{ skillId, targetLevel, notes? }] }` — rejects duplicate `skillId` (`400`) |

## Availability

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/availability/me` | JWT | Lists caller's UTC windows |
| POST | `/availability` | JWT | `{ startTime, endTime, label? }` — `400` invalid range, `409` overlap |
| PATCH | `/availability/:id` | JWT | Owner only (`403` otherwise); `409` on overlap |
| DELETE | `/availability/:id` | JWT | Owner only (`403` otherwise) |

## Matches

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/matches` | JWT | Computes/persists reciprocal matches sorted by score desc |
| GET | `/matches/:id` | JWT | Pair participant only (`403` IDOR protection) |

## Sessions

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| POST | `/sessions` | JWT | `{ teacherId, learnerId, skillId, startTime, endTime, credits, notes? }` — `201`, `400`, `403`, `409 SLOT_CONFLICT` |
| GET | `/sessions?status=&role=` | JWT | Lists caller's sessions filtered by status or role (`teacher`/`learner`) |
| GET | `/sessions/:id` | JWT | Participant only (`403` otherwise); includes reviews & settlement rows |
| PATCH | `/sessions/:id/accept` | JWT | Non-requester participant only; `REQUESTED -> ACCEPTED`; re-checks overlap |
| PATCH | `/sessions/:id/reject` | JWT | Non-requester participant only; `REQUESTED -> REJECTED` |
| PATCH | `/sessions/:id/cancel` | JWT | Participant only; `REQUESTED` anytime; `ACCEPTED` ≥ `CANCEL_CUTOFF_HOURS` (2h) before start |
| POST | `/sessions/:id/complete` | JWT | Participant only; atomic settlement; **idempotent** retry returns `200` with `alreadyCompleted: true` |

## Wallet & Ledger

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/wallet` | JWT | Balance, `ledgerSum`, `isReconciled`, `transactionCount` (strictly for `req.user.id`) |
| GET | `/wallet/transactions?limit=&offset=` | JWT | Immutable ledger entries ordered newest first |

## Reviews

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| POST | `/sessions/:id/reviews` | JWT | `{ rating: 1..5, comment? }` — participant of `COMPLETED` session only; `409` on duplicate |
| GET | `/users/:id/reviews` | JWT | Rating summary + verified completed-session reviews |

## Private Chat (HTTP + Socket.IO)

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/conversations` | JWT | Caller's conversations |
| POST | `/conversations` | JWT | `{ otherUserId }` — normalized `(min, max)` pair |
| GET | `/conversations/:id/messages?limit=&offset=` | JWT | Member only (`403` IDOR protection) |
| POST | `/conversations/:id/messages` | JWT | Member only; persists to MySQL + emits `message:new` |

Socket.IO events (handshake requires `auth: { token: "<jwt>" }`):
- Client → Server: `conversation:join(conversationId, ack)` (verifies `conversation_members`)
- Client → Server: `message:send({ conversationId, body }, ack)` (persists to MySQL before emitting)
- Server → Room: `message:new(message)`
