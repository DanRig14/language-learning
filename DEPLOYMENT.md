# Tulumi Production Deployment Guide
## Vercel (Frontend) + Render Free (FastAPI) + Supabase Free (PostgreSQL)

This guide deploys **Tulumi** at **$0/month** while preserving all existing users, passwords, XP, streaks, 12 Learning Path chapters (134 lessons), Vocabulary/Kanji/Grammar SRS schedules, Reading, Listening, Speaking, Writing, JLPT Preparation Center, and Immersion World progress across your phone and computer.

---

## Architecture Overview

```text
Phone / Computer Browser
        │
        ▼  HTTPS
  Vercel Hobby (frontend/)       ← React + TypeScript + Vite SPA
        │                           Env: VITE_API_URL=https://tulumi-api.onrender.com/api/v1
        ▼  HTTPS + JWT Bearer
  Render Free (backend/)         ← Python + FastAPI + SQLAlchemy + Alembic
        │                           Health: GET /health
        ▼  PostgreSQL + SSL
  Supabase Free PostgreSQL       ← Cloud PostgreSQL (all 16 migrations + user data)
```

---

## Step 1: Create Your Free Supabase PostgreSQL Database

1. Go to [https://supabase.com](https://supabase.com) and create a free account and **New Project** (e.g., `tulumi-prod`).
2. Choose a strong database password and save it safely.
3. Wait ~1–2 minutes for PostgreSQL to provision.
4. Click **Connect** (top bar) → **Connection String** → **Session pooler** (IPv4-compatible, port `5432`, required for Render Free which uses IPv4).
5. Copy the URI — it looks like:
   ```text
   postgresql://postgres.<project-ref>:<PASSWORD>@aws-0-<region>.pooler.supabase.com:5432/postgres
   ```
   > **Note:** Tulumi's `backend/app/core/config.py` automatically converts `postgresql://` → `postgresql+psycopg://` and enforces `sslmode=require` for all non-local hosts.
   > If your password contains special characters (`@`, `#`, `%`, `/`), URL-encode them first (or generate an alphanumeric password).

---

## Step 2: Safe Data Migration Plan (Local PostgreSQL → Supabase)

> **Never reset or overwrite your local database.** These commands only **read** from your local database and write into your brand-new empty Supabase database.

### 2A. Apply all 16 Alembic migrations to Supabase first
From your Mac terminal (do **not** modify your local `backend/.env`):

```bash
cd backend
export SUPABASE_DB_URL="postgresql://postgres.<project-ref>:<PASSWORD>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require"
DATABASE_URL="$SUPABASE_DB_URL" .venv/bin/alembic upgrade head
```

Verify Alembic reports `Running upgrade ... -> 0016`.

### 2B. Export your local PostgreSQL data (data-only, preserving UUIDs & relationships)
```bash
pg_dump \
  --host=127.0.0.1 \
  --port=5432 \
  --username=danielr \
  --dbname=japanese_learning \
  --data-only \
  --column-inserts \
  --disable-triggers \
  --exclude-table=alembic_version \
  --file=/tmp/tulumi_local_data.sql
```

This preserves:
- `users` (including exact UUIDs and Argon2 password hashes) and `oauth_accounts`
- `user_learning_profiles`, `daily_activity_logs`, `xp_events`, `user_daily_challenges`, `achievements`, `user_achievements`
- `learning_path_progress`, `lesson_session_states`
- `kana_*`, `vocab_*`, `kanji_*`, `grammar_*`, `mistake_entries`, `item_mastery`, `arcade_*`
- `reading_*`, `listening_*`, `speaking_*`, `writing_*`, `audio_assets`, `user_audio_preferences`
- `user_jlpt_profiles`, `jlpt_*`
- `immersion_*`

### 2C. Import into Supabase
```bash
psql "$SUPABASE_DB_URL" --single-transaction --set ON_ERROR_STOP=1 -f /tmp/tulumi_local_data.sql
```

### 2D. Verify row counts (Local vs. Supabase)
Run this read-only comparison to confirm every table matches 100%:

```bash
cat << 'SQL' > /tmp/verify_counts.sql
SELECT relname AS table_name, n_live_tup AS approx_rows
FROM pg_stat_user_tables
ORDER BY relname;
SQL

echo "=== LOCAL ==="
psql -h 127.0.0.1 -p 5432 -U danielr -d japanese_learning -f /tmp/verify_counts.sql

echo "=== SUPABASE ==="
psql "$SUPABASE_DB_URL" -f /tmp/verify_counts.sql
```

For exact counts on core user tables:
```bash
for tbl in users user_learning_profiles learning_path_progress vocab_srs_cards kanji_srs_cards jlpt_exam_attempts immersion_attempts; do
  L=$(psql -h 127.0.0.1 -p 5432 -U danielr -d japanese_learning -tAc "SELECT count(*) FROM $tbl;")
  S=$(psql "$SUPABASE_DB_URL" -tAc "SELECT count(*) FROM $tbl;")
  echo "$tbl: local=$L supabase=$S"
done
```

Delete the temporary dump file after verification:
```bash
rm -f /tmp/tulumi_local_data.sql /tmp/verify_counts.sql
```

---

## Step 3: Curriculum Seeding (Fresh Database Only)

If you migrated your local database in Step 2, **all seeded curriculum content is already in Supabase** — skip to Step 4.

If you instead start with a **fresh** empty Supabase database, run these idempotent seeders once against `SUPABASE_DB_URL`:

```bash
cd backend
DATABASE_URL="$SUPABASE_DB_URL" .venv/bin/python -c "
from app.core.database import SessionLocal
from app.services.jlpt import ensure_jlpt_question_bank_seeded
from app.services.immersion import ensure_immersion_scenarios_seeded
db = SessionLocal()
print('JLPT questions:', ensure_jlpt_question_bank_seeded(db))
print('Immersion scenarios:', ensure_immersion_scenarios_seeded(db))
db.close()
"
DATABASE_URL="$SUPABASE_DB_URL" .venv/bin/python scripts/import_native_audio.py
```
*(Kana, Vocabulary, Kanji, Grammar KB, Reading Library, and Achievements also auto-seed idempotently on first API request.)*

---

## Step 4: Deploy FastAPI Backend on Render (Free Tier)

1. Push your repository to GitHub (make sure `backend/.env` is in `.gitignore` and **never** committed).
2. Go to [https://render.com](https://render.com) → **New +** → **Web Service** (or **Blueprint** using the included `render.yaml`).
3. Configure the service:
   - **Root Directory:** `backend`
   - **Runtime:** `Python 3`
   - **Instance Type:** `Free`
   - **Build Command:**
     ```bash
     pip install --upgrade pip && pip install -r requirements.txt
     ```
   - **Start Command:**
     ```bash
     alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT
     ```
   - **Health Check Path:** `/health`
4. Add these **Environment Variables** in Render:

| Key | Value |
|---|---|
| `ENVIRONMENT` | `production` |
| `PYTHON_VERSION` | `3.12.8` |
| `DATABASE_URL` | Your Supabase Session Pooler URI (with `?sslmode=require`) |
| `SECRET_KEY` | Output of `openssl rand -hex 32` |
| `ALGORITHM` | `HS256` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `10080` *(7 days)* |
| `CORS_ORIGINS` | `https://your-app.vercel.app` *(update once Vercel URL is created)* |
| `AUDIO_CACHE_DIR` | `/tmp/tulumi_audio_library` |

5. Deploy and verify `https://<your-service>.onrender.com/health` returns:
   ```json
   {"status": "ok", "database": "connected"}
   ```

---

## Step 5: Deploy React + Vite Frontend on Vercel (Free Hobby)

1. Go to [https://vercel.com](https://vercel.com) → **Add New…** → **Project** → import your GitHub repository.
2. Configure:
   - **Root Directory:** `frontend`
   - **Framework Preset:** `Vite` *(auto-detected via `frontend/vercel.json`)*
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Add **Environment Variable**:

| Key | Value |
|---|---|
| `VITE_API_URL` | `https://<your-render-service>.onrender.com/api/v1` *(no trailing slash)* |

4. Click **Deploy**.
5. Copy your live Vercel URL (e.g., `https://tulumi.vercel.app`), return to Render → **Environment**, set `CORS_ORIGINS=https://tulumi.vercel.app`, and redeploy Render.

---

## Step 6: Post-Deployment Verification Checklist

1. **Auth & Login:** Open your Vercel URL on desktop → log in with your migrated account (or register a new account).
2. **SPA Refresh:** Refresh `/path`, `/jlpt`, `/immersion`, and `/reading` — confirm zero 404 errors.
3. **Cross-Device Sync:** Complete 1 review or lesson on your computer → open your Vercel URL on your phone, log in with the same account → verify XP, streak, and lesson completion match immediately.
4. **Audio Playback:** Tap play on any vocabulary/listening/immersion dialogue → verify audio plays and caches cleanly in `/tmp/tulumi_audio_library`.
5. **Redeploy Persistence:** Trigger a redeploy on Render or Vercel → confirm your account and all progress remain intact in Supabase.

---

## Step 7: Troubleshooting Common Issues

- **First request takes ~30–50s:** Render's Free tier spins down after 15 minutes of inactivity. Once awake, responses are fast.
- **CORS error in browser console:** Verify `CORS_ORIGINS` in Render matches your exact Vercel URL (`https://...` with no trailing slash). If using Vercel preview URLs, separate multiple origins with commas.
- **Database connection refused / IPv6 error on Render:** Use Supabase's **Session Pooler** URI (`*.pooler.supabase.com:5432`), not the direct IPv6-only host.
- **Supabase project paused:** Supabase Free pauses after 7 days of zero database queries. Open the Supabase dashboard and click **Restore / Resume** — no data is lost.
- **404 on page refresh in Vercel:** Confirm Vercel's **Root Directory** is set to `frontend` so `frontend/vercel.json` rewrites are active.
