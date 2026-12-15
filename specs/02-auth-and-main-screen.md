# Feature Spec: Authentication & Main Screen

## User Stories
1. **Register:** As a new user, I can create an account with an email, username, and password.
2. **Log In:** As a registered user, I can log in with my email and password.
3. **Main Screen:** After logging in, I see a clean main screen displaying `"Hello, [username]!"` and a Log Out button.
4. **Route Protection:** If I am not logged in and try to visit the main screen, I am redirected to the Login page.
5. **Log Out:** Clicking Log Out clears my session and returns me to the Login page.

---

## Security & Auth Rules
- **Password Hashing:** Passwords are never stored in plain text. Hash using `bcrypt` or `argon2` before saving to `users.password_hash`.
- **Session Tokens:** On successful login or registration, the backend returns a signed **JWT access token** containing the user's `id` (`sub`).
- **Validation:**
  - `email`: valid email format, normalized to lowercase, must be unique.
  - `username`: 2–50 characters, trimmed.
  - `password`: minimum 8 characters.
- **Generic Login Errors:** Invalid email or wrong password both return `401 Unauthorized` with `"Invalid email or password"` (do not reveal which one was wrong).

---

## Backend API Endpoints

Base prefix: `/api/v1`

### 1. `POST /api/v1/auth/register`
Creates a new user account and returns a JWT token + user info.
- **Request Body:**
  ```json
  {
    "email": "user@example.com",
    "username": "Kenji",
    "password": "securepassword123"
  }
  ```
- **Responses:**
  - `201 Created`:
    ```json
    {
      "access_token": "<jwt>",
      "token_type": "bearer",
      "user": {
        "id": "uuid",
        "email": "user@example.com",
        "username": "Kenji"
      }
    }
    ```
  - `409 Conflict`: Email already registered.
  - `422 Unprocessable Entity`: Validation error (e.g., short password, invalid email).

### 2. `POST /api/v1/auth/login`
Authenticates an existing user.
- **Request Body:**
  ```json
  {
    "email": "user@example.com",
    "password": "securepassword123"
  }
  ```
- **Responses:**
  - `200 OK`: Same shape as `/register` (`access_token`, `token_type`, `user`).
  - `401 Unauthorized`: Invalid email or password (or account has no password set).

### 3. `GET /api/v1/auth/me`
Returns the currently authenticated user.
- **Headers:** `Authorization: Bearer <jwt>`
- **Responses:**
  - `200 OK`:
    ```json
    {
      "id": "uuid",
      "email": "user@example.com",
      "username": "Kenji"
    }
    ```
  - `401 Unauthorized`: Missing, expired, or invalid token.

---

## Frontend Screens & Routing

| Route | Access | Behavior |
| :--- | :--- | :--- |
| `/login` | Public (redirects to `/` if already logged in) | Email + password form, link to `/register`, error banner |
| `/register` | Public (redirects to `/` if already logged in) | Email + username + password form, link to `/login`, error banner |
| `/` (Main Screen) | **Protected** (redirects to `/login` if not authenticated) | Displays `"Hello, [username]!"` and a **Log Out** button |

### Auth State Lifecycle (Frontend)
1. On app load, if a token exists in `localStorage`, call `GET /api/v1/auth/me` to verify it and populate the user in `AuthContext`.
2. Show a brief loading state while checking the token so protected routes don't flicker.
3. If `/me` fails (`401`), clear the token and redirect to `/login`.
4. Clicking **Log Out** removes the token, clears `AuthContext`, and navigates to `/login`.

---

## Acceptance Criteria
- [ ] Creating an account inserts a row in `users` with a hashed password (never plaintext).
- [ ] Duplicate email registration returns `409` and displays a clear error message in the UI.
- [ ] Logging in with valid credentials redirects to `/` and displays `"Hello, [username]!"`.
- [ ] Visiting `/` while logged out redirects to `/login`.
- [ ] Refreshing `/` while logged in keeps the user logged in.
- [ ] Clicking Log Out clears the session and prevents returning to `/` without logging in again.
