# Project Overview & Folder Structure

## Goal
Build the initial foundation of a Japanese language learning web application with a clean, beginner-friendly architecture:
- **Backend:** Python + FastAPI + PostgreSQL
- **Frontend:** React + TypeScript + Tailwind CSS
- **Current Scope:** Email/password authentication and a protected main screen (`"Hello, [username]!"`)

## Out of Scope (Current Phase)
To avoid unnecessary complexity, the following are **not** part of this initial phase:
- Hiragana / Katakana, Vocabulary, Kanji, Grammar, Spaced Repetition (SRS), Progress Tracking, AI Conversation, and Mobile apps
- Google OAuth implementation (the database is designed for it now, but the OAuth flow will be added later)

---

## Proposed Folder Structure

```text
learning-app/
├── specs/                          # Project specifications (source of truth)
│   ├── 00-overview.md              # Scope, stack, and folder structure
│   ├── 01-database.md              # PostgreSQL schema & OAuth-ready design
│   └── 02-auth-and-main-screen.md  # Auth flows, API contracts, and UI spec
├── backend/                        # Python + FastAPI API
│   ├── alembic/                    # Database migrations
│   ├── app/
│   │   ├── core/                   # Config, database connection, security (hashing/JWT)
│   │   ├── models/                 # SQLAlchemy models (User, OAuthAccount)
│   │   ├── schemas/                # Pydantic request/response schemas
│   │   ├── routers/                # API route handlers (auth)
│   │   └── main.py                 # FastAPI app entry point & CORS setup
│   ├── tests/                      # Backend API tests
│   ├── .env.example                # Example environment variables
│   ├── alembic.ini
│   └── requirements.txt
├── frontend/                       # React + TypeScript + Tailwind CSS
│   ├── src/
│   │   ├── api/                    # Simple fetch/axios wrapper for backend calls
│   │   ├── components/             # Reusable UI pieces (ProtectedRoute, Navbar, etc.)
│   │   ├── context/                # AuthContext (user state, login, register, logout)
│   │   ├── pages/                  # LoginPage, RegisterPage, MainPage
│   │   ├── App.tsx                 # Route definitions
│   │   └── main.tsx                # App entry point
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   └── tailwind.config.js
└── docker-compose.yml              # Local PostgreSQL database container
```

## Why This Structure?
- **Flat & Beginner-Friendly:** `backend/` and `frontend/` are clearly separated without complex monorepo tooling.
- **Easy to Grow:** As learning modules (Kana, SRS, Vocab) are added later, they can be added as new files under `backend/app/routers/`, `backend/app/models/`, and `frontend/src/pages/` without restructuring.
