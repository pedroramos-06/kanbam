# Spec Delta: Identity, Accounts and Profiles — V2

Status: proposed
Module id: `identity`
Depends on: — (first module in `spec/capability-map.md`)
Inherits: everything from `SPEC.md` unless changed below.

## Objective

Replace V1's implicit single local user with real accounts: open signup, username/password login, logout, server-side sessions, and an editable profile with a required display name and an avatar (initials/color by default, optional uploaded image). This is the foundation for board sharing (`sharing`) and card assignment (`assignment`).

## Current Behavior

- There is no authentication: every `/api/**` request acts as the single local user.
- There are no users, profiles, avatars or sessions.

## New Behavior

### Domain model and persistence

New migration `V3__users.sql` creates `users`:

| Column | Rule |
|---|---|
| `id` | identity primary key |
| `username` | required, unique (stored lowercase), 3–30 chars, matches `[a-z0-9_]{3,30}` after trimming/lowercasing |
| `display_name` | required, trimmed, 1–60 chars |
| `password_hash` | required, BCrypt hash (never the plain password) |
| `avatar_key` | nullable; generated filename of the uploaded avatar, null means default avatar |

No email, no account deletion, no roles on users (board roles live in `sharing`).

Uploaded avatars are stored under `backend/data/avatars/` (inside the already-gitignored `data/` directory) under generated names. Replacing or removing an avatar deletes the previous file. Database stores only `avatar_key`, never binary image data.

### Authentication and session

- Spring Security (`spring-boot-starter-security`, plus `spring-boot-starter-security-test` in test scope — approved in the V2 intent) handles password hashing and the security filter chain.
- Login creates a server-side HTTP session. Cookie `JSESSIONID` is `HttpOnly` and `SameSite=Lax`; session fixation protection is on.
- CSRF protection is enabled with a cookie/header token: `XSRF-TOKEN` cookie, `X-XSRF-TOKEN` header on every state-changing request. `GET /api/auth/csrf` returns 204 and ensures the cookie is set so the front end can bootstrap the token before signup/login.
- Logout invalidates the session and clears the cookie.
- Every endpoint under `/api/**` except `POST /api/auth/signup`, `POST /api/auth/login` and `GET /api/auth/csrf` requires an authenticated session. Unauthenticated requests return 401 with the standard error shape and `code: UNAUTHENTICATED`.
- Invalid login credentials (unknown username or wrong password) return 401 `INVALID_CREDENTIALS` with the same generic message for both cases.
- Passwords are 8–72 characters and are never returned in any response or logged.

### API contract

All paths under `/api`. JSON in/out except the avatar upload and avatar image responses.

| Method | Path | Auth | Body / result |
|---|---|---|---|
| POST | `/auth/signup` | public | `{username, displayName, password}` → 201 `UserResponse`, starts a session |
| POST | `/auth/login` | public | `{username, password}` → 200 `UserResponse`, starts a session |
| POST | `/auth/logout` | required | no body → 204, invalidates session |
| GET | `/auth/csrf` | public | no body → 204, ensures `XSRF-TOKEN` cookie |
| GET | `/auth/me` | required | → 200 `UserResponse` |
| PATCH | `/users/me` | required | `{displayName}` → 200 `UserResponse` |
| PUT | `/users/me/avatar` | required | multipart field `file` → 200 `UserResponse` |
| DELETE | `/users/me/avatar` | required | → 200 `UserResponse` with `avatarUrl: null` |
| GET | `/users` | required | → 200 list of all registered users as `UserSummary`, ordered by display name then id |
| GET | `/users/{id}/avatar` | required | → 200 image bytes with the stored content type; 404 `NOT_FOUND` if user unknown or has no uploaded avatar |

`UserResponse` / `UserSummary`: `{ id, username, displayName, avatarUrl }`. `avatarUrl` is `/api/users/{id}/avatar` when an image is uploaded, otherwise `null` (the UI renders the default initials avatar). Responses never include `passwordHash` or `avatarKey`.

Avatar upload validation: required non-empty file, declared and actual content PNG, JPEG or WebP, at most 2 MB. Invalid type, empty or oversized files → 400 `VALIDATION_FAILED`; the old avatar (if any) stays unchanged. Spring multipart limits are configured to allow the 2 MB file.

### Default avatar

When `avatarUrl` is null, the front end renders a deterministic initials avatar: 1–2 uppercase initials from the display name (fallback to username if needed) on a color chosen from the design palette by a stable hash of the user id, legible in both light and dark themes. Initials update when the display name changes; the color stays stable for the user.

### Error codes added

| Code | HTTP | When |
|---|---|---|
| `UNAUTHENTICATED` | 401 | No valid session on a protected endpoint |
| `INVALID_CREDENTIALS` | 401 | Wrong username or password on login |
| `USERNAME_TAKEN` | 409 | Signup username already exists (case-insensitive) |

`VALIDATION_FAILED` (400) and `NOT_FOUND` (404) keep their V1 meaning and shape.

### Front end

- On load, the app calls `GET /api/auth/me`. If 401, it shows the login/signup screen (toggle between the two, generic error on bad login, field errors from server) instead of boards.
- Any later 401 from any API call clears the authenticated state and returns to the login screen.
- Header shows the current user's avatar and display name, a profile control and a logout button.
- Profile control opens a dedicated **profile screen** (a view in React state, not a modal and not a new router dependency): it shows the user's avatar (large preview), username (read-only), display-name edit form, avatar upload with client hints for type/size and server errors shown, avatar remove action returning to initials/color, and a back control to the boards list. The profile screen works from both the board list and a board view without losing the selected board state when returning.
- Profile screen is reachable from the header on every authenticated view.
- Avatars use one shared component with the initials fallback everywhere they appear.
- Existing V1 board/column/card UI remains behaviorally the same once authenticated, apart from the auth header additions.

### Inherited with deltas

- **Tech Stack:** add Spring Security starter (and security test starter) as approved. Everything else unchanged.
- **Project Structure:** new `backend/src/main/java/com/example/kanban/user/` (or `identity/`) package for users, auth, profile, avatar storage; `frontend/src/features/auth/` and `frontend/src/features/profile/` (including the dedicated profile screen); avatar component under `frontend/src/components/`. No front-end router is added; the profile screen is selected via React state like boards.
- **Commands:** unchanged (`./mvnw test`, `./mvnw verify`, `npm test`, `npm run test:e2e`, etc.).
- **Code Style:** unchanged; passwords hashed with a delegating/BCrypt `PasswordEncoder` bean; no credentials in logs.
- **Testing Strategy:** add back-end integration tests for signup/login/logout/me/profile/avatar/CSRF/401s and persistence of users and avatars across restart; front-end component tests for auth gate, forms, avatar fallback, profile screen, 401 redirect; Playwright covers signup → create board → logout → login → board still visible.

## Success Criteria

- **ID-1:** Signup with valid username/displayName/password creates a user, returns 201 with `UserResponse`, starts a session, and never exposes the password or hash.
- **ID-2:** Signup rejects duplicate usernames case-insensitively with 409 `USERNAME_TAKEN`; rejects invalid username/displayName/password with 400 `VALIDATION_FAILED`.
- **ID-3:** Login with correct credentials returns 200 and starts a session; wrong username or password returns 401 `INVALID_CREDENTIALS` with an identical message for both.
- **ID-4:** Logout invalidates the session; a subsequent protected request returns 401 `UNAUTHENTICATED`.
- **ID-5:** Every V1 board/column/card endpoint returns 401 `UNAUTHENTICATED` without a valid session, and succeeds with one.
- **ID-6:** `GET /api/auth/me` returns the current user; `PATCH /api/users/me` updates display name with the same validation and returns the updated user.
- **ID-7:** Avatar upload accepts PNG/JPEG/WebP up to 2 MB, stores the file under `backend/data/avatars/`, sets `avatarUrl`, and serves the bytes from `GET /api/users/{id}/avatar`; replacing it deletes the old file.
- **ID-8:** Invalid avatar type, empty file or > 2 MB returns 400 `VALIDATION_FAILED` and leaves the existing avatar unchanged; removing an avatar returns `avatarUrl: null` and deletes the file.
- **ID-9:** With no uploaded avatar, the UI renders initials + stable palette color; after upload it renders the image; after removal it returns to initials.
- **ID-10:** `GET /api/users` requires authentication and lists all registered users with only `{id, username, displayName, avatarUrl}`.
- **ID-11:** State-changing requests without a valid CSRF token are rejected; the front end bootstraps the token via `GET /api/auth/csrf` and mutations succeed.
- **ID-12:** Users, profiles and uploaded avatars survive a back-end restart; V1 WIP/sort behavior and existing error shape remain unchanged once authenticated.
- **ID-13:** The front end shows login/signup when unauthenticated, clears auth state on any 401, and exposes a dedicated profile screen reachable from the header on every authenticated view, where the user can edit display name, upload/remove their avatar and return to the boards list; logout is in the header.

## Boundaries

Only deltas from `SPEC.md`:

- **Always:** hash passwords with BCrypt; require authentication on every non-public endpoint; validate username/display name/password/avatar on the server; never log or return secrets; keep avatar storage inside `backend/data/`.
- **Ask first:** any dependency beyond the approved Spring Security starters; any change to session cookie attributes, password rules or avatar limits.
- **Never:** store plain-text passwords; expose password hashes or avatar keys; trust client-side validation alone; allow avatar files outside `backend/data/avatars/`; commit uploaded avatars.

## Out of Scope

- OAuth/social login, password reset, email verification, 2FA, remember-me, account deletion.
- Multiple avatars/galleries, image cropping/resizing, CDN/object storage.
- Email addresses, user search, admin user management.
- Per-user UI theme persistence (theme remains per browser as in V1).
