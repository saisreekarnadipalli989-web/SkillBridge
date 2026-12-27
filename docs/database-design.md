# Database Design

**Engine:** MySQL 8.0+ with **InnoDB** (`utf8mb4`, `utf8mb4_unicode_ci`), UTC default session timezone (`+00:00`).

## Normalization Decisions

- **1NF (Atomic values):** No comma-separated skill lists or arrays inside `users`. Teaching and learning skills live in dedicated junction tables (`user_teaching_skills`, `user_learning_skills`).
- **2NF (No partial dependencies):** In junction tables (`(user_id, skill_id)`), attributes like `proficiency_level` and `target_level` depend on the **entire** composite primary key, not on `user_id` or `skill_id` alone.
- **3NF (No transitive dependencies):** Skill `name` and `category` live solely in `skills`, never duplicated onto junction tables or `sessions`.
- **Intentional Denormalization (Audited Cache):**
  - `wallets.balance` stores the current balance for fast `O(1)` reads and atomic `CHECK (balance >= 0)` / `WHERE balance >= ?` enforcement. It is strictly reconciled against `SUM(wallet_transactions.amount)`.
  - `matches` persists deterministic heuristic scores and JSON reasons so repeated pair queries reuse a single canonical row ID (`user_a_id < user_b_id`).

## MySQL 8.0 Referential-Action Note (Error 3823)

In MySQL 8.0, a column referenced in a `CHECK` constraint **cannot** participate in a foreign key with `ON DELETE CASCADE` or `ON DELETE SET NULL`. Therefore, `matches`, `sessions`, `reviews`, and `conversations` use `ON DELETE RESTRICT` on user FK columns that also appear in `CHECK` constraints (`user_a_id < user_b_id`, `teacher_id <> learner_id`, `reviewer_id <> reviewee_id`). This also preserves financial and review audit trails.

## Tables, Constraints & Indexes

| Table | Primary Key | Unique Constraints | Check Constraints | Key Indexes |
| --- | --- | --- | --- | --- |
| `users` | `id` | `uq_users_email (email)` | — | PK, UK |
| `skills` | `id` | `uq_skills_name (name)` | — | `idx_skills_category (category)` |
| `user_teaching_skills` | `(user_id, skill_id)` | PK enforces no dupes | — | `idx_uts_skill_user (skill_id, user_id)` |
| `user_learning_skills` | `(user_id, skill_id)` | PK enforces no dupes | — | `idx_uls_skill_user (skill_id, user_id)` |
| `availability` | `id` | — | `end_time > start_time` | `idx_availability_user_time (user_id, start_time, end_time)` |
| `matches` | `id` | `uq_matches_pair (user_a_id, user_b_id)` | `user_a_id < user_b_id`, `score <= 100` | `idx_matches_user_a_score`, `idx_matches_user_b_score` |
| `sessions` | `id` | — | `end_time > start_time`, `credits > 0`, `teacher_id <> learner_id` | `idx_sessions_teacher_status_time`, `idx_sessions_learner_status_time`, `idx_sessions_status_start`, `idx_sessions_skill` |
| `wallets` | `id` | `uq_wallets_user (user_id)` | `balance >= 0` | PK, UK |
| `wallet_transactions` | `id` | `uq_wt_idempotency_key (idempotency_key)` | `amount <> 0`, `balance_after >= 0` | `idx_wt_wallet_created (wallet_id, created_at)`, `idx_wt_session` |
| `reviews` | `id` | `uq_reviews_session_reviewer (session_id, reviewer_id)` | `rating BETWEEN 1 AND 5`, `reviewer_id <> reviewee_id` | `idx_reviews_reviewee_created (reviewee_id, created_at)` |
| `conversations` | `id` | `uq_conversations_pair (user_a_id, user_b_id)` | `user_a_id < user_b_id` | `idx_conversations_user_b` |
| `conversation_members` | `(conversation_id, user_id)` | PK | — | `idx_cm_user` |
| `messages` | `id` | — | — | `idx_messages_conv_created (conversation_id, created_at)` |
