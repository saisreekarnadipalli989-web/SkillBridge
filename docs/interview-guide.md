# SkillBridge Interview Guide

## Module-by-Module Overview

1. **Auth (`authService.js`, `middleware/auth.js`)** — Hashes passwords with `bcryptjs`, signs HS256 JWTs with `sub = userId`, creates `users` + `wallets` + `OPENING_GRANT` atomically.
2. **Skills (`skillService.js`, `skillRepository.js`)** — Manages many-to-many teaching/learning lists through junction tables with composite primary keys.
3. **Availability (`availabilityService.js`)** — Stores UTC intervals, rejects overlaps with `startA < endB AND endA > startB`, allows back-to-back slots.
4. **Matching (`matchingService.js`, `matchRepository.js`)** — Reciprocal `EXISTS` SQL filter + deterministic 100-pt heuristic + normalized pair storage (`user_a_id < user_b_id`).
5. **Sessions (`sessionService.js`, `sessionRepository.js`)** — Server-enforced state machine with `users -> sessions` lock ordering to prevent double-booking and AB-BA deadlocks.
6. **Wallet (`walletService.js`, `walletRepository.js`)** — Atomic settlement in one InnoDB transaction, ascending `wallets` locks, `affectedRows === 1`, unique `idempotency_key`.
7. **Reviews (`reviewService.js`)** — Eligible only on `COMPLETED` sessions, one per reviewer per session.
8. **Chat (`chatService.js`, `socket.js`)** — JWT socket auth + MySQL membership verification + DB-first message persistence.

## 32 Likely Interview Questions & Accurate Answers

1. **What problem does SkillBridge solve?** It enables cashless peer-to-peer learning using time credits, ensuring mutual skill compatibility, conflict-free scheduling, and tamper-resistant credit accounting.
2. **Why MySQL InnoDB instead of MongoDB?** SkillBridge relies on strict relational integrity, multi-row ACID transactions, foreign keys, `CHECK` constraints, `UNIQUE` idempotency keys, and row-level `SELECT ... FOR UPDATE` locks.
3. **Why MySQL instead of PostgreSQL?** Both work well; MySQL 8.0 InnoDB was specified and gives strong transactional guarantees. The honest trade-off is that PostgreSQL offers `EXCLUDE USING gist` for range exclusion natively, whereas MySQL requires parent-row serialization (`users ... FOR UPDATE`) to close empty-range phantom races.
4. **Why `mysql2/promise` with parameterized SQL instead of Prisma/Sequelize?** Explicit SQL keeps transaction boundaries, `FOR UPDATE` locking, conditional `UPDATE`s, and `affectedRows` checks completely visible with zero ORM magic.
5. **Why Express.js instead of NestJS or Django?** Express is lightweight, widely understood, matches the JavaScript full-stack requirement, and keeps the layered architecture transparent for learning and interviews.
6. **Why JWT instead of server-side sessions?** Stateless verification avoids a session lookup on every API call and simplifies horizontal scaling and Socket.IO handshake auth. Trade-off: immediate revocation before expiry needs a denylist or short-lived tokens + refresh cookies.
7. **Why `bcryptjs` instead of SHA-256?** SHA-256 is too fast and vulnerable to GPU brute force. `bcrypt` is intentionally slow, embeds a per-user random salt, and supports tunable cost factor (`BCRYPT_SALT_ROUNDS`).
8. **Why store passwords as salted hashes instead of encrypting them?** Encryption is reversible if the key leaks. Password verification only requires one-way matching.
9. **How do you prevent SQL injection?** Every repository uses parameterized `?` placeholders with `pool.execute(sql, params)`, plus Zod validates types/formats and `multipleStatements` is `false`.
10. **What is IDOR and how do you prevent it?** Insecure Direct Object Reference happens when User C changes `/api/sessions/5` to access User A↔B's session. Every protected service verifies `req.user.id` (from JWT, never body!) against resource ownership or participant columns.
11. **Why normalize skills into junction tables instead of a comma-separated string?** Junction tables satisfy 1NF, enforce FK integrity and uniqueness `(user_id, skill_id)`, allow per-relationship attributes (`proficiency_level`), and support fast indexed joins.
12. **Explain 1NF, 2NF, and 3NF in SkillBridge.** 1NF: atomic columns, no CSV lists. 2NF: `proficiency_level` depends on the full `(user_id, skill_id)` key. 3NF: skill name/category live only in `skills`.
13. **Why keep `wallets.balance` if `wallet_transactions` exists?** Fast `O(1)` reads and atomic `CHECK (balance >= 0)` + `WHERE balance >= ?` enforcement. Every balance update writes a ledger row in the same transaction so `balance === SUM(amount)` holds continuously.
14. **Why store all timestamps in UTC?** Daylight Saving Time (DST) creates ambiguous/missing local hours. UTC makes interval overlap math exact; the client converts to the user's IANA timezone on display.
15. **What is the interval overlap formula?** Half-open `[startA, endA)` overlaps `[startB, endB)` iff `startA < endB AND endA > startB`. Strict `<` and `>` allow back-to-back sessions (`10:00–11:00` and `11:00–12:00`).
16. **How does reciprocal matching avoid duplicate `(A, B)` and `(B, A)` records?** `normalizePair()` puts the smaller user ID in `user_a_id`, reinforced by `UNIQUE (user_a_id, user_b_id)` and `CHECK (user_a_id < user_b_id)`.
17. **Why is matching a weighted heuristic instead of ML?** Cold-start marketplaces lack training data. A transparent 50/25/15/10 heuristic is deterministic, debuggable, and explainable to users ("Why matched").
18. **Why isn't a pre-check (`SELECT` then `INSERT`) safe for booking?** Two concurrent requests can both read "0 conflicts" and both insert overlapping rows (a classic TOCTOU race / write skew).
19. **How does SkillBridge make booking concurrency-safe in MySQL?** It locks both participant `users` rows in ascending ID order (`FOR UPDATE`), then executes a locking overlap query (`FOR UPDATE`), then inserts while holding locks until `COMMIT`.
20. **Why lock `users` rows instead of only `sessions` rows?** When a teacher has zero existing sessions in that slot, there are no `sessions` rows to lock. Locking the parent `users` rows serializes concurrent empty-range inserts for the same user.
21. **How did you fix the potential deadlock between `acceptSession` and `requestSession`?** Both now acquire locks in strict order: `users(minId) -> users(maxId) -> sessions(id)`.
22. **What are the 4 Coffman deadlock conditions?** Mutual Exclusion, Hold and Wait, No Preemption, and Circular Wait. Ascending lock ordering breaks **Circular Wait**.
23. **How do you prevent double-crediting on retried completion calls?** Three layers: (1) `SELECT ... FROM sessions WHERE id = ? FOR UPDATE` + status check returning idempotently if `COMPLETED`; (2) conditional `UPDATE sessions ... WHERE id = ? AND status = 'ACCEPTED'` checking `affectedRows === 1`; (3) `UNIQUE (idempotency_key)` on `wallet_transactions`.
24. **Why check `affectedRows === 1` on SQL `UPDATE`s?** If another transaction changed the row status or balance concurrently, `UPDATE` succeeds with 0 affected rows instead of throwing an error. Checking `=== 1` catches silent no-ops and aborts cleanly.
25. **Why lock wallets in ascending `user_id` order during settlement?** If Alice completes a session where she pays Bob while Bob simultaneously completes a reverse session paying Alice, unsorted locking causes an AB-BA deadlock. Sorting breaks the cycle.
26. **What happens if the server crashes after debiting the learner but before crediting the teacher?** Because both run inside one InnoDB transaction (`withTransaction`), MySQL automatically rolls back the debit, leaving balances, session status, and ledger untouched.
27. **What HTTP status code should slot conflicts and duplicate reviews return?** `409 Conflict` — the request is syntactically valid and authorized, but conflicts with current resource state.
28. **Why return the same message for unknown email and wrong password on login?** Returning different messages leaks which emails are registered (user enumeration).
29. **Why is MySQL Error 3823 relevant in this schema?** MySQL 8.0 forbids `ON DELETE CASCADE`/`SET NULL` on FK columns also used in `CHECK` constraints, so those FKs use `ON DELETE RESTRICT`.
30. **Why persist Socket.IO messages in MySQL instead of only emitting them?** In-memory emits vanish on refresh or server restart and can't be audited. MySQL persistence guarantees chat history survives restarts.
31. **How does the app verify Socket.IO security?** Every handshake verifies the JWT before connecting, and every `conversation:join` / `message:send` checks `conversation_members` in MySQL server-side.
32. **Why choose React + JavaScript over TypeScript or Next.js?** JavaScript reduces boilerplate for a student-readable full-stack SPA, and React + Vite avoids SSR complexity that isn't required for an authenticated dashboard app.

## 12 Tricky Scenario Questions

1. **Two different learners (Bob and Carol) click "Book" for Alice at 10:00–11:00 at the exact same millisecond.** Both call `lockUsersInOrder` and contend on Alice's `users` row lock. First commits (`201`); second runs locking overlap check, sees the committed `REQUESTED` row, and returns `409 SLOT_CONFLICT`.
2. **Alice teaches Python to Bob and Bob teaches React to Alice; both click "Complete" on their respective sessions simultaneously.** Both call `lockWalletsInOrder(minId, maxId)`, so both acquire the exact same wallet first — zero AB-BA deadlock.
3. **A network timeout makes the frontend retry `POST /api/sessions/10/complete` twice.** Second call locks session 10, sees `status === 'COMPLETED'`, and returns `200 { alreadyCompleted: true }` with the existing ledger entries and zero extra balance change.
4. **A learner has 60 credits and accepts two 60-credit sessions.** Under MVP (no escrow), both can be accepted. The first completes and leaves balance `0`. The second fails at completion with `409 INSUFFICIENT_CREDITS` and rolls back. Production fix: escrow `RESERVED` credits on acceptance.
5. **User submits `PATCH /api/users/me` with `{ "user_id": 2, "bio": "hacked" }`.** Zod strips unknown `user_id` and `patchMe` passes `req.user.id` from the verified JWT — User 2 is untouched.
6. **User A adds `10:00–11:00` and `11:00–12:00` back-to-back.** Because overlap uses strict inequalities (`10:00 < 12:00` is false against `[11,12)` when checking `10:00 < 12:00 AND 11:00 > 11:00` -> `false`), both succeed cleanly.
7. **User A and B have a mutual match, then A removes React from their learning list.** `getMatchDetails` re-checks current skill intersections and flags `isCurrentlyReciprocal: false` instead of silently showing stale reciprocity.
8. **A user passes `userId = 2` to `/api/wallet?userId=2`.** Ignored — `getWallet` always queries by `req.user.id` from the verified JWT.
9. **A celebrity teacher receives 500 concurrent booking requests.** Locking the single `users` row serializes all 500 requests (even for non-overlapping hours!). Scaling path: bucketed `user_time_slots` table with `UNIQUE (user_id, slot_start)` so only overlapping time buckets contend.
10. **DST spring-forward/fall-back happens on booking day.** Stored `DATETIME` values are UTC, which has no DST jumps, so overlap math stays exact.
11. **An attacker connects to Socket.IO without a token or emits `conversation:join` for another user's chat.** Handshake rejects missing/invalid JWT; `conversation:join` queries `conversation_members` and returns `{ ok: false, error: 'Forbidden...' }`.
12. **One participant tries to review a `REJECTED` or `ACCEPTED` session.** Server rejects with `409 SESSION_NOT_COMPLETED`; only participants of a `COMPLETED` session can write at most one review (`UNIQUE (session_id, reviewer_id)`).
