# Japanese Learning App

A Japanese language learning web application built with **React, TypeScript, Tailwind CSS, Python, FastAPI, and PostgreSQL**.

## Specifications
See [specs/00-overview.md](specs/00-overview.md), [specs/01-database.md](specs/01-database.md), and [specs/02-auth-and-main-screen.md](specs/02-auth-and-main-screen.md).

## Local Development

### 1. Database (PostgreSQL)
Ensure PostgreSQL is running on port `5432` (either locally via Homebrew or with `docker compose up -d`).

### 2. Backend (FastAPI)
```bash
cd backend
.venv/bin/alembic upgrade head
.venv/bin/uvicorn app.main:app --reload --port 8000
```
Run backend tests:
```bash
cd backend
.venv/bin/pytest -v
```

### 3. Frontend (React + Vite)
```bash
cd frontend
npm run dev
```
Open http://localhost:5173 in your browser.
