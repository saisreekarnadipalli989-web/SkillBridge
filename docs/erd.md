# Entity-Relationship Diagram (ERD)

This diagram matches `server/migrations/001_initial_schema.sql` and `server/migrations/002_chat_schema.sql` exactly.

```mermaid
erDiagram
  users ||--o{ user_teaching_skills : "teaches"
  skills ||--o{ user_teaching_skills : "offered_by"

  users ||--o{ user_learning_skills : "wants_to_learn"
  skills ||--o{ user_learning_skills : "requested_by"

  users ||--o{ availability : "publishes"

  users ||--o{ matches : "user_a_id (min)"
  users ||--o{ matches : "user_b_id (max)"

  users ||--o{ sessions : "teaches (teacher_id)"
  users ||--o{ sessions : "learns (learner_id)"
  users ||--o{ sessions : "requests (requested_by_id)"
  users ||--o{ sessions : "cancels (cancelled_by_id)"
  skills ||--o{ sessions : "covers"

  users ||--|| wallets : "owns"
  wallets ||--o{ wallet_transactions : "records"
  sessions ||--o{ wallet_transactions : "settles"

  sessions ||--o{ reviews : "receives"
  users ||--o{ reviews : "writes (reviewer_id)"
  users ||--o{ reviews : "receives (reviewee_id)"

  users ||--o{ conversations : "user_a_id (min)"
  users ||--o{ conversations : "user_b_id (max)"
  conversations ||--o{ conversation_members : "includes"
  users ||--o{ conversation_members : "joins"
  conversations ||--o{ messages : "contains"
  users ||--o{ messages : "sends"

  users {
    BIGINT id PK
    VARCHAR email UK
    VARCHAR name
    VARCHAR password_hash
    VARCHAR headline
    TEXT bio
    VARCHAR timezone
    VARCHAR avatar_url
    TIMESTAMP created_at
    TIMESTAMP updated_at
  }

  skills {
    BIGINT id PK
    VARCHAR name UK
    VARCHAR category
    VARCHAR description
    TIMESTAMP created_at
  }

  user_teaching_skills {
    BIGINT user_id PK, FK
    BIGINT skill_id PK, FK
    ENUM proficiency_level
    VARCHAR notes
    TIMESTAMP created_at
  }

  user_learning_skills {
    BIGINT user_id PK, FK
    BIGINT skill_id PK, FK
    ENUM target_level
    VARCHAR notes
    TIMESTAMP created_at
  }

  availability {
    BIGINT id PK
    BIGINT user_id FK
    DATETIME start_time
    DATETIME end_time
    VARCHAR label
    TIMESTAMP created_at
    TIMESTAMP updated_at
  }

  matches {
    BIGINT id PK
    BIGINT user_a_id FK, UK
    BIGINT user_b_id FK, UK
    TINYINT score
    TINYINT skill_score
    TINYINT availability_score
    TINYINT proficiency_score
    TINYINT profile_score
    JSON reasons_json
    TIMESTAMP computed_at
  }

  sessions {
    BIGINT id PK
    BIGINT teacher_id FK
    BIGINT learner_id FK
    BIGINT skill_id FK
    BIGINT requested_by_id FK
    BIGINT cancelled_by_id FK
    DATETIME start_time
    DATETIME end_time
    INT credits
    ENUM status
    VARCHAR notes
    VARCHAR cancel_reason
    DATETIME accepted_at
    DATETIME rejected_at
    DATETIME cancelled_at
    DATETIME completed_at
  }

  wallets {
    BIGINT id PK
    BIGINT user_id FK, UK
    INT balance
    TIMESTAMP created_at
    TIMESTAMP updated_at
  }

  wallet_transactions {
    BIGINT id PK
    BIGINT wallet_id FK
    BIGINT session_id FK
    ENUM tx_type
    INT amount
    INT balance_after
    VARCHAR idempotency_key UK
    VARCHAR description
    TIMESTAMP created_at
  }

  reviews {
    BIGINT id PK
    BIGINT session_id FK
    BIGINT reviewer_id FK
    BIGINT reviewee_id FK
    TINYINT rating
    VARCHAR comment
    TIMESTAMP created_at
  }

  conversations {
    BIGINT id PK
    BIGINT user_a_id FK, UK
    BIGINT user_b_id FK, UK
    TIMESTAMP created_at
    TIMESTAMP updated_at
  }

  conversation_members {
    BIGINT conversation_id PK, FK
    BIGINT user_id PK, FK
    DATETIME last_read_at
    TIMESTAMP joined_at
  }

  messages {
    BIGINT id PK
    BIGINT conversation_id FK
    BIGINT sender_id FK
    TEXT body
    TIMESTAMP created_at
  }
```
