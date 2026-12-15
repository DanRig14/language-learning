# Database Specification (PostgreSQL)

## Design Goals
1. Store user accounts securely in PostgreSQL.
2. Support email/password login now.
3. Allow Google OAuth to be added later **without** rewriting or migrating core user tables.

---

## Tables

### 1. `users`
Stores the core user identity.

| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | Primary Key, default `gen_random_uuid()` | Unique user ID |
| `email` | `VARCHAR(255)` | Unique, Not Null | Lowercased email address |
| `username` | `VARCHAR(50)` | Not Null | Display name shown on the main screen (`"Hello, [username]!"`) |
| `password_hash` | `VARCHAR(255)` | **Nullable** | Hashed password (nullable so future OAuth-only users don't need a password) |
| `is_active` | `BOOLEAN` | Not Null, default `true` | Allows disabling accounts later |
| `created_at` | `TIMESTAMPTZ` | Not Null, default `now()` | Account creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | Not Null, default `now()` | Last update timestamp |

### 2. `oauth_accounts` (Schema-ready for future Google OAuth)
Links external OAuth providers (like Google) to a row in `users`.

| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | Primary Key, default `gen_random_uuid()` | Unique link ID |
| `user_id` | `UUID` | Foreign Key → `users.id` (`ON DELETE CASCADE`), Not Null | Owner user |
| `provider` | `VARCHAR(50)` | Not Null | e.g., `"google"` |
| `provider_user_id` | `VARCHAR(255)` | Not Null | Unique user ID from the provider (Google `sub`) |
| `created_at` | `TIMESTAMPTZ` | Not Null, default `now()` | When the provider was linked |

**Unique Constraint:** `(provider, provider_user_id)` so the same Google account cannot be linked to two different users.

---

## Why This Makes Future Google OAuth Easy
- **Nullable `password_hash`:** A user who signs up with Google later won't have a password, and the table already supports that.
- **Separate `oauth_accounts` table:** One user can have email/password, Google OAuth, or both linked to the same `users.id`, without adding `google_id` columns to `users`.
