# Task List: Users, Profiles, Board Sharing and Card Assignment (V2)

Source: `spec/SPEC-identity.md`, `spec/SPEC-sharing.md`, `spec/SPEC-assignment.md`, `spec/capability-map.md`, `CONSTRAINTS.md`. Plan and decisions: `tasks/plan.md`.

**Shorthand used below**
- `…/kanban/` = `backend/src/main/java/com/example/kanban/` (the test tree mirrors it under `backend/src/test/java/com/example/kanban/`).
- **BE** = `./mvnw test` run from `backend/`; **BE-verify** = `./mvnw verify`; **FE** = `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` run from `frontend/`; **E2E** = `npm run test:e2e` from `frontend/`.
- Spec IDs (`ID-*`, `SHARE-*`, `ASSIGN-*`) point to the V2 delta specs; V1 IDs point to `SPEC.md`.
- **Impeccable commands** are invoked through the project's installed `impeccable` skill in `Operate` mode (per `AGENTS.md`): `/impeccable context`, `/impeccable shape <target>`, `/impeccable critique <target>`, `/impeccable audit <target>`, `/impeccable polish <target>`, `/impeccable document`; rendered captures use `<skill-base-dir>/scripts/impeccable shot <page> --viewport 320x800,768x900,1024x900,1440x900` (or the Playwright equivalent if the installed CLI lacks `shot`). Runtime/review files stay under gitignored `.impeccable/`; `DESIGN.md`, `PRODUCT.md` and `.impeccable/surfaces/` briefs stay tracked.
- **Standing gate (every task, on top of its own criteria):** checks that exist are run and reported with real results; Floor review of the diff (no new suppressions, coverage exclusions, stubs, skipped or deleted tests, secrets); rule test written before or with the change; Definition of Done (verified at runtime, no dead code or debug output, no unrelated refactors); WIP invariants and sorting unchanged; stress thread/iteration counts unchanged; Pedro reviews the diff before merge. Front-end UI tasks additionally complete their Impeccable steps and record the review artifacts.

Sizes follow the skill scale (XS 1 file, S 1-2, M 3-5, L 5-8). Mechanical test-migration tasks are noted where they touch more files without changing product behavior.

---

# Phase 1: Identity — accounts, sessions, profiles

## Task 1a: Identity persistence and security foundation

**Description:** Add the `users` table, the `User` entity/repository, and the Spring Security foundation: BCrypt password encoder, session cookie and CSRF configuration, JSON 401/403 handlers in the standard error shape, new error codes and the `CurrentUser` component. Existing board endpoints remain temporarily open until Task 3c; auth endpoints are built in 1b.

**Acceptance criteria:**
- [x] `V3__users.sql` creates `users` with `id`, unique lowercase `username`, required `display_name`, required `password_hash`, nullable `avatar_key`; Flyway validate passes on a fresh schema.
- [x] `spring-boot-starter-security` and test-scope `spring-boot-starter-security-test` are added; versions come from the pinned Spring Boot parent (no guessed versions).
- [x] Security config uses BCrypt, server sessions (`JSESSIONID`, HttpOnly, SameSite=Lax, session fixation protection), CSRF cookie/header (`XSRF-TOKEN` / `X-XSRF-TOKEN`) and JSON `UNAUTHENTICATED` 401 / `FORBIDDEN` 403 handlers; `ErrorCode` gains `UNAUTHENTICATED`, `INVALID_CREDENTIALS`, `USERNAME_TAKEN`, `FORBIDDEN`, `ALREADY_MEMBER`.
- [x] `CurrentUser` resolves the authenticated user id from the security context; no password/hash is ever exposed or logged.
- [x] Existing V1 suite remains green (board endpoints still open in this intermediate task).

**Verification:**
- [x] Tests pass: BE (new security/user persistence tests; existing suite unchanged)
- [x] Build succeeds: BE
- [x] Manual check: context starts with Flyway V3 on a fresh H2 database; `users` table exists with expected constraints

**Dependencies:** None

**Files likely touched:**
- `backend/src/main/resources/db/migration/V3__users.sql`
- `…/kanban/user/User.java`, `UserRepository.java`, `CurrentUser.java`
- `…/kanban/security/SecurityConfig.java`, `SecurityErrorHandlers.java` (names may vary)
- `…/kanban/common/error/ErrorCode.java`, `GlobalExceptionHandler.java` if needed
- `backend/pom.xml`
- New tests under `backend/src/test/java/…/user/` and `…/security/`

**Estimated scope:** M/L (≈8 files)

## Task 1b: Auth API: signup, login, logout, csrf, me

**Description:** Implement the public auth endpoints and authenticated `me` endpoint on top of Task 1a: signup auto-logs in, login starts a session, logout invalidates it, `/auth/csrf` bootstraps the CSRF cookie, `/auth/me` returns the current user. Keep existing board endpoints open until 3c.

**Acceptance criteria:**
- [x] `POST /api/auth/signup` validates username (`[a-z0-9_]{3,30}` after trim/lowercase), display name (1–60) and password (8–72); duplicates return 409 `USERNAME_TAKEN`; success returns 201 `UserResponse` and a session; password is BCrypt-hashed.
- [x] `POST /api/auth/login` returns 200 `UserResponse` for valid credentials and 401 `INVALID_CREDENTIALS` with the same message for unknown user or wrong password.
- [x] `POST /api/auth/logout` invalidates the session (204); `GET /api/auth/csrf` returns 204 and sets `XSRF-TOKEN`; `GET /api/auth/me` returns the current user or 401 `UNAUTHENTICATED`.
- [x] CSRF rejection on signup/login/me mutation paths returns the standard error shape; responses never include password/hash/avatar key.
- [x] Auth integration tests cover success, validation, duplicates, wrong credentials, logout invalidation and CSRF behavior (ID-1, ID-2, ID-3, ID-4, ID-11).

**Verification:**
- [x] Tests pass: BE (`AuthApiTest` etc.)
- [x] Build succeeds: BE
- [x] Manual check: curl signup → cookie jar → me → logout → me returns 401 with standard JSON shape

**Dependencies:** Task 1a

**Files likely touched:**
- `…/kanban/user/AuthController.java`, `AuthService.java`, `UserDtos.java`
- `…/kanban/security/SecurityConfig.java` (public matchers)
- Tests: `backend/src/test/java/…/user/AuthApiTest.java`

**Estimated scope:** M (5-6 files)

## Checkpoint A: Auth API works (Tasks 1a-1b)
- [x] `./mvnw test` is green; zero skipped tests
- [x] Signup/login/logout/csrf/me verified through MockMvc with standard error shapes
- [x] Flyway V3 applies on a clean schema; no applied migration edited
- [x] Floor review of the diff; review with Pedro before proceeding

## Task 2: Back-end auth test harness (MockMvc sessions/CSRF, HTTP cookie jar)

**Description:** Build the reusable test authentication support before enforcing auth globally: a MockMvc helper that creates users, obtains sessions and applies CSRF to mutations, and an HTTP `BoardApi` extension with a cookie jar and CSRF header for the real-HTTP stress tests. Existing endpoints are still open, so existing tests can be migrated safely in 3a/3b.

**Acceptance criteria:**
- [x] `AuthTestSupport` (or equivalent) creates users through the real signup/login API (or repository + BCrypt) and returns a session + CSRF-aware request post-processors; helpers assert standard 401/403 shapes.
- [x] `BoardApi` HTTP helper stores `JSESSIONID` and `XSRF-TOKEN` cookies from responses, fetches `/api/auth/csrf`, sends `X-XSRF-TOKEN` on mutations, and can sign up/login a named user; existing stress tests can use it unchanged in thread/iteration counts.
- [x] The helper is covered by its own tests and does not bypass the security filter chain or disable CSRF.
- [x] Full existing BE suite remains green.

**Verification:**
- [x] Tests pass: BE (helper tests + existing suite)
- [x] Build succeeds: BE
- [x] Manual check: a MockMvc mutation without CSRF is rejected; with helper session + CSRF succeeds

**Dependencies:** Task 1b

**Files likely touched:**
- `backend/src/test/java/com/example/kanban/support/AuthTestSupport.java` (new)
- `backend/src/test/java/com/example/kanban/support/MockMvcBoardApi.java`
- `backend/src/test/java/com/example/kanban/support/BoardApi.java`
- Tests under `backend/src/test/java/…/support/`

**Estimated scope:** M (4-5 files)

## Task 3a: Migrate board/column/common API tests to authenticated requests

**Description:** Mechanically migrate existing board, column and common/error MockMvc tests to use the Task 2 auth helper: each test creates/uses an authenticated owner and sends CSRF on mutations. No assertions are weakened; behavior is unchanged because endpoints remain open until 3c.

**Acceptance criteria:**
- [x] Board API/edit-delete/repository/sort tests and column create/delete/patch tests authenticate with the shared helper; mutations include CSRF.
- [x] `GlobalExceptionHandlerTest` and other common tests still pass with standard error shapes; no test is skipped/deleted or assertion weakened.
- [x] All tests pass both before and after enforcement is flipped in 3c (the helper makes requests valid in both states).

**Verification:**
- [x] Tests pass: BE (`board/*`, `column/*`, `common/*`)
- [x] Build succeeds: BE
- [x] Manual check: none beyond tests

**Dependencies:** Task 2

**Files likely touched:**
- `backend/src/test/java/…/board/*Test.java`
- `backend/src/test/java/…/column/*Test.java`
- `backend/src/test/java/…/common/error/*Test.java`
- Shared support imports

**Estimated scope:** L (mechanical test migration, no product code)

## Task 3b: Migrate card, placement stress and persistence tests to authenticated requests

**Description:** Mechanically migrate card API tests, placement stress/race tests, `PersistenceTest` and race assertion helpers to authenticate as board owners using the Task 2 helper, preserving real HTTP concurrency and all stress counts.

**Acceptance criteria:**
- [x] Card create/move/reorder/sorted/edit-delete/repository tests authenticate and send CSRF; all WIP/sort assertions remain unchanged.
- [x] All `stress` tests use `BoardApi` with session/CSRF cookies and keep `ConcurrencySupport.THREADS = 8` and `ITERATIONS = 25` unchanged; outcomes remain 201/409 only.
- [x] `PersistenceTest` authenticates and still proves data survives restart; no skipped/deleted tests or weakened assertions.

**Verification:**
- [x] Tests pass: BE (`card/*`, `placement/*`, `PersistenceTest`)
- [x] Build succeeds: BE
- [x] Manual check: none beyond tests

**Dependencies:** Task 2

**Files likely touched:**
- `backend/src/test/java/…/card/*Test.java`
- `backend/src/test/java/…/placement/*StressTest.java`
- `backend/src/test/java/…/PersistenceTest.java`
- `backend/src/test/java/…/support/RaceAssertions.java` (if needed)

**Estimated scope:** L (mechanical test migration, no product code)

## Task 3c: Enforce authentication on all `/api/**` + 401 contract tests

**Description:** Flip the security filter chain so every `/api/**` endpoint except signup/login/csrf requires an authenticated session, and add contract tests proving every V1 endpoint returns 401 `UNAUTHENTICATED` without a session and succeeds with one.

**Acceptance criteria:**
- [x] Security config requires authentication for all `/api/**` except `POST /api/auth/signup`, `POST /api/auth/login`, `GET /api/auth/csrf`; unknown `/api/**` paths return standard 401/404 shape as specified.
- [x] Integration tests hit every V1 board/column/card endpoint unauthenticated and assert 401 `UNAUTHENTICATED` with standard shape; authenticated requests still pass (ID-5).
- [x] Full BE suite (`./mvnw test`) is green after enforcement; stress tests still pass under `./mvnw verify` (or are scheduled for the checkpoint run).

**Verification:**
- [x] Tests pass: BE (`./mvnw test`; `./mvnw verify` before checkpoint sign-off)
- [x] Build succeeds: BE
- [x] Manual check: curl `/api/boards` without cookie returns 401 standard JSON; with session cookie returns 200

**Dependencies:** Tasks 3a, 3b

**Files likely touched:**
- `…/kanban/security/SecurityConfig.java`
- `backend/src/test/java/…/security/AuthContractTest.java` (new)
- Maybe `GlobalExceptionHandler` for unmatched `/api` paths

**Estimated scope:** S/M (3 files)

## Checkpoint B: Back-end auth enforced; full back-end suite green (Tasks 2-3c)
- [x] `./mvnw verify` green including all `stress` tests; zero skipped tests
- [x] Every V1 endpoint returns 401 `UNAUTHENTICATED` unauthenticated and works authenticated
- [x] No stress thread/iteration count lowered; no test weakened or skipped
- [x] Floor review of the diff; review with Pedro before proceeding

## Task 4: Profile and avatar API (display name, avatar upload/remove/serve, user list)

**Description:** Add the authenticated profile endpoints and avatar storage: update display name, upload/replace/remove avatar, serve avatar bytes, and list all registered users for the sharing add-member picker.

**Acceptance criteria:**
- [x] `PATCH /api/users/me` updates display name (1–60 trimmed) and returns `UserResponse`; validation errors use 400 `VALIDATION_FAILED`.
- [x] `PUT /api/users/me/avatar` accepts multipart `file` only for non-empty PNG/JPEG/WebP ≤ 2 MB (validated by content), stores under `backend/data/avatars/` with a generated filename, deletes the old file on replace, and returns `UserResponse` with `avatarUrl`.
- [x] `DELETE /api/users/me/avatar` clears `avatar_key`, deletes the file and returns `avatarUrl: null`; `GET /api/users/{id}/avatar` serves the image with the right content type or 404 `NOT_FOUND`; `GET /api/users` returns all users ordered by display name then id with only `{id, username, displayName, avatarUrl}`.
- [x] Invalid/empty/oversized uploads return 400 `VALIDATION_FAILED` and leave the old avatar untouched; avatars survive restart; multipart limits configured for 2 MB (ID-6, ID-7, ID-8, ID-10, ID-12).
- [x] Tests cover all endpoints, validation, file cleanup and persistence across restart.

**Verification:**
- [x] Tests pass: BE (profile/avatar/user-list API + persistence tests)
- [x] Build succeeds: BE
- [x] Manual check: upload/remove avatar with curl; file exists under `backend/data/avatars/` only while set; `GET /api/users` omits private fields

**Dependencies:** Tasks 1b, 3c

**Files likely touched:**
- `…/kanban/user/UserController.java`, `UserService.java`, `AvatarStorage.java`, `UserDtos.java`
- `backend/src/main/resources/application.yml` (multipart limits)
- Tests: `…/user/ProfileApiTest.java`, `AvatarApiTest.java`, `UserListApiTest.java`
- `.gitignore` only if `backend/data/` coverage needs checking (already ignored)

**Estimated scope:** M/L (≈6 files)

## Task 5: Front-end API client CSRF/session support + auth API/types/hooks

**Description:** Update the typed API client for cookie sessions and CSRF, and add the auth/profile/user API modules, TypeScript types and TanStack Query hooks. No rendered UI change in this task.

**Acceptance criteria:**
- [x] `apiRequest` sends credentials, bootstraps `GET /api/auth/csrf` before the first state-changing request when the token cookie is absent, reads `XSRF-TOKEN` and sends `X-XSRF-TOKEN` on mutations; 401/403 errors still surface as `ApiError` with the standard body.
- [x] Types add `User`, `Member`, `Role`, board `role`/`owner`, card `assignee`, and request inputs include `assigneeId` (types only; API calls added where needed).
- [x] Auth/profile API functions cover signup, login, logout, me, update display name, upload/remove avatar, list users, avatar URL helper; hooks/query keys are consistent with existing TanStack Query style.
- [x] Unit tests cover CSRF bootstrap/header behavior, credentials, 204 handling, error parsing and auth API requests; existing client tests remain green.

**Verification:**
- [x] Tests pass: FE (`client.test.ts`, auth API tests; existing tests)
- [x] Build succeeds: FE (`typecheck`, `lint`, `build`)
- [x] Manual check: none (no UI); **Impeccable:** no visual surface changed, so no `context`/`critique`/`audit`/`shot`/`polish` steps are required; record this in the task notes

**Task notes:** No visual surface changed, so no Impeccable `context`/`critique`/`audit`/`shot`/`polish` steps were required. Existing test fixtures gained the new required response fields; the jsdom test baseline now supplies an `XSRF-TOKEN` cookie and client tests clear it when exercising CSRF bootstrap.

**Dependencies:** Task 4 (contract), Task 1b

**Files likely touched:**
- `frontend/src/api/client.ts`, `frontend/src/api/types.ts`
- `frontend/src/api/auth.ts` (new), `frontend/src/api/users.ts` (new)
- Tests: `frontend/src/api/client.test.ts`, `frontend/src/api/auth.test.ts`

**Estimated scope:** M (5 files)

## Task 6: Front-end auth gate, login/signup screen, header/logout, 401 handling

**Description:** Replace the always-open app shell with an auth gate: load `/api/auth/me`, show a login/signup screen when unauthenticated, render the authenticated header with avatar/display name/logout, and clear auth/query state on any 401. Update existing App tests to an authenticated baseline and add auth flow tests.

**Impeccable steps (required):**
- Load the `impeccable` skill in `Operate` mode; run `/impeccable context --target frontend/src/features/auth` (or the auth/login surface path); read `DESIGN.md`, `PRODUCT.md` and the relevant surface brief.
- Run `/impeccable shape` for the login/signup screen and authenticated header before coding; create/update the surface brief under `.impeccable/surfaces/` and record the Operate direction (no new visual world; inherit `DESIGN.md` tokens).
- Before closing: run `/impeccable critique` on the auth screen/header, triage findings (fix P0/P1, record decisions for P2/P3); run `/impeccable audit` (advisory triage per `CONSTRAINTS.md`); capture screenshots at 320, 768, 1024 and 1440 in light and dark under `.impeccable/review/identity-auth/` with a README naming each file; run `/impeccable polish` on the touched surfaces; run `/impeccable document` if the header/auth introduces new tokens or component rules and update `DESIGN.md`.

**Acceptance criteria:**
- [x] On load, `App` calls `GET /api/auth/me`; 401 shows login/signup screen with a toggle, field errors from server and generic login error; successful signup/login stores the user in auth state and shows the boards list.
- [x] Header shows current user's avatar, display name, profile control and logout; logout calls API, clears auth state and query cache, returns to login/signup.
- [x] Any 401 from any API call clears authenticated state and query cache and returns to login/signup (ID-13); 403 messages are shown from the server.
- [x] Existing V1 UI tests are updated to authenticated baseline without weakening assertions; new tests cover auth gate, signup/login, logout, 401 redirect, header rendering.
- [x] Impeccable steps completed and artifacts recorded (`.impeccable/review/identity-auth/`).

**Verification:**
- [x] Tests pass: FE (new auth tests + updated App tests; full suite)
- [x] Build succeeds: FE (`typecheck`, `lint`, `build`)
- [x] Manual check: signup → create board → logout → login → board still visible
- [x] Impeccable: critique/audit findings triaged and recorded; screenshots + README saved; `DESIGN.md` updated if needed

**Task notes:** Impeccable run in `Operate` mode: `context` and `shape` brief recorded at `.impeccable/surfaces/frontend-src-features-auth-authscreen-tsx.md`; dual-agent `critique` scored 25/40 (3 P1, 12 P2, 5 P3; snapshot `.impeccable/critique/2026-12-18T17-24-52Z__frontend-src-features-auth-authscreen-tsx.md`, closed after fixes); Pedro chose header/profile affordance first, P1 + all P2 plus F16, copy normalized to `Log in` / `Sign up` with `Welcome back` / `Create your account`, minimal profile + session-expired notice, and merge/refresh for DESIGN.md. Fixed F1–F15, F16 and F20 (including right-aligned header cluster, pending/error focus, profile back label/focus/name wrap, selected toggle check+ring, arrow-key mode switch, password hint/reveal, client validation, human error copy, "Log in instead", session-expired notice with preserved username, plain gate error); deferred P3 F17 (panel padding, now documented as 24px for auth/profile panels), F18 (loading geometry), F19 (mode switch clears password). `audit` scored 19/20 (0 P0/P1/P2, 4 P3; report `.impeccable/audit/2026-12-18T17-49-10Z__frontend-src-features-auth-authscreen-tsx.md`); 32 captures + README under `.impeccable/review/identity-auth/`; `polish` and `document` merged into `DESIGN.md` (new Auth Gate/Header/Profile component rules, no new tokens) and refreshed `.impeccable/design.json`; Impeccable updated to v4.13.16 and doctor run. FE: 32 files / 317 tests, lines 99.0% (up from 98.64%), changed lines 98%, floor-guard clean.

**Dependencies:** Tasks 5, 1b, 3c

**Files likely touched:**
- `frontend/src/App.tsx`, `frontend/src/App.test.tsx`
- `frontend/src/features/auth/*` (new Login/Signup screen, auth state hook/component, tests)
- `frontend/src/components/Header` / `Avatar` integration (new or App header)
- `frontend/src/api/auth.ts` hooks
- `.impeccable/surfaces/*` (new auth/header surface brief) and `.impeccable/review/identity-auth/README.md`
- `DESIGN.md` only if new tokens/component rules are added

**Estimated scope:** L (≈7-8 files; UI slice with tests)

## Task 7: Front-end profile screen and Avatar component (initials/color fallback)

**Description:** Build the reusable Avatar component (uploaded image or deterministic initials + palette color) and the dedicated profile screen (large preview, read-only username, display name form, avatar upload/remove, back control), reachable from the header on every authenticated view without adding a router.

**Impeccable steps (required):**
- Run `/impeccable context --target frontend/src/features/profile`; read `DESIGN.md` and existing surface briefs.
- Run `/impeccable shape` for the profile screen and avatar component; create/update `.impeccable/surfaces/` brief in Operate mode (avatar color palette and profile layout rules).
- Before closing: `/impeccable critique` on profile/avatar, triage findings; `/impeccable audit` (advisory triage); screenshots at 320, 768, 1024 and 1440 light/dark (uploaded avatar, initials fallback, error state) under `.impeccable/review/profile/` with README; `/impeccable polish`; `/impeccable document` to update `DESIGN.md` with avatar colors/initials rules and profile component rules.

**Acceptance criteria:**
- [x] `Avatar` renders the uploaded image when `avatarUrl` is present, otherwise deterministic 1–2 uppercase initials from display name (fallback username) on a palette color derived from a stable user-id hash; legible in both themes and accessible name provided.
- [x] Profile screen is a React-state view (`profile` view in App), reachable from header on board list and board view, with back control preserving the selected board when opened from a board.
- [x] Display name edit validates and shows server errors; avatar upload shows client hints and server errors; remove returns to initials/color; updates refresh current user and any visible avatars (ID-9, ID-13).
- [x] Tests cover Avatar fallback/image/theme tokens, profile form success/validation, upload/remove flows, navigation/back behavior, and existing component tests remain green.
- [x] Impeccable steps completed and artifacts recorded (`.impeccable/review/profile/`).

**Verification:**
- [x] Tests pass: FE (Avatar/profile tests + full suite)
- [x] Build succeeds: FE (`typecheck`, `lint`, `build`)
- [x] Manual check: upload PNG/JPEG/WebP, reject oversize/wrong type, remove returns to initials in both themes
- [x] Impeccable: critique/audit findings triaged; screenshots + README saved; `DESIGN.md` updated via `document`

**Task notes:** Impeccable run in `Operate` mode: `context --target frontend/src/features/profile`; surface brief at `.impeccable/surfaces/frontend-src-features-profile-profilescreen-tsx.md`; dual-agent `critique` scored 26/40 (0 P0, 2 P1, 7 P2, 15 P3; snapshot `.impeccable/critique/2026-12-18T19-00-58Z__frontend-src-features-profile-profilescreen-tsx.md`, closed after fixes); fixed P1s (stale avatar after replace via per-URL display revision + `structuralSharing: false`; long username/unbroken name overflow via `grid-cols-1`/`min-w-0`/`wrap-anywhere`) and all P2s plus selected P3s (image-error initials fallback, custom 32px `Choose image` file control, persistent polite live region, validation on file choice, serialized profile mutations, Save disabled until changed, display-name hint, remove hover/focus-ring fixes, grapheme-safe initials, 24px large initials, busy preview). `audit` scored 19/20 (0 P0/P1/P2, 5 P3; report `.impeccable/audit/2026-12-18T19-01-35Z__frontend-src-features-profile-profilescreen-tsx.md`); 26 captures + README under `.impeccable/review/profile/`; `polish` and `document` updated `DESIGN.md` and `.impeccable/design.json` with avatar identity tones, initials/refresh/fallback rules and profile component rules. Pedro’s decisions on deferred P3s: keep fixed `Back to boards`; accept silent draft discard on Back; keep the profile panel left-aligned at 1440; keep `maxLength={60}` with the visible `1–60 characters.` hint. Checks: FE 33 files / 364 tests, lines 99.14% (diff coverage 99%); `typecheck`, `lint`, `build` pass; `scripts/check.sh task` passes (BE clean test, floor/secret clean); detector 0 findings; live check verified PNG/JPEG/WebP uploads, oversize/wrong-type rejection, replace cache-busting, remove returning to initials in both themes, and 320px no-overflow for max-length identity values.

**Dependencies:** Tasks 6, 4

**Files likely touched:**
- `frontend/src/components/Avatar.tsx`, `Avatar.test.tsx`
- `frontend/src/features/profile/ProfileScreen.tsx`, `ProfileScreen.test.tsx`
- `frontend/src/api/users.ts` (hooks)
- `frontend/src/App.tsx` (view state), `frontend/src/App.test.tsx`
- `.impeccable/surfaces/*` (profile/avatar brief), `.impeccable/review/profile/README.md`, `DESIGN.md`

**Estimated scope:** L (≈7 files)

## Checkpoint C: Identity complete (Tasks 4-7)
- [x] BE `./mvnw test` green; FE `typecheck`, `lint`, `test`, `build` green; zero skipped tests
- [x] Signup/login/logout/profile/avatar/user-list work against the real backend; 401 handling and profile screen verified
- [x] Impeccable reviews recorded for auth and profile surfaces; no unresolved P0/P1 without Pedro's decision
- [x] Floor review of the diff; review with Pedro before proceeding

---

# Phase 2: Sharing — board ownership, membership and roles

## Task 8a: Sharing schema and membership model (V4, BoardMember, board owner relation)

**Description:** Add the sharing migration and persistence model: `boards.owner_id`, `board_members` with `(board_id, user_id, role)`, `BoardMember` entity/repository, and `Board` owner relation. Fresh DB assumed; V1/V2/V3 migrations untouched.

**Acceptance criteria:**
- [x] `V4__board_sharing.sql` adds `boards.owner_id BIGINT NOT NULL` FK to `users`, creates `board_members` with composite PK, role check (`owner`/`member`) and cascade FKs; Flyway validates on a clean schema.
- [x] `BoardMember` entity/repository supports find by board+user, list by board ordered owner first then user display name/id, and cascade on board delete.
- [x] `Board` owns its `owner` relation; no public setter for owner changes outside the creation path; tests verify owner row creation/cascade and that an owner row cannot be removed by repository misuse (service rule tested in 8b/10).
- [x] Existing BE tests remain green after adding nullable/backfill-free migration on clean test DB (test fixtures updated where needed).

**Verification:**
- [x] Tests pass: BE (repository/migration/cascade tests)
- [x] Build succeeds: BE
- [x] Manual check: inspect schema on clean H2; delete a board removes `board_members` rows

**Dependencies:** Task 4 (users table/API), Checkpoint C for full stack; can start after 1a/3c for backend

**Files likely touched:**
- `backend/src/main/resources/db/migration/V4__board_sharing.sql`
- `…/kanban/sharing/BoardMember.java`, `BoardMemberRepository.java`, `BoardRole.java`
- `…/kanban/board/Board.java`
- Tests: `…/sharing/BoardMemberRepositoryTest.java`

**Estimated scope:** M (5 files)

## Task 8b: Board ownership and visibility API (owner row, filtered list, role/owner fields)

**Description:** Update board creation to create the board, default columns, and owner membership in one transaction; filter `GET /api/boards` to owned/shared boards; add `role` and `owner` to board responses; enforce board creation owner invariant.

**Acceptance criteria:**
- [ ] `POST /api/boards` sets the authenticated user as owner and creates exactly one `owner` membership row in the same transaction as default columns; failure rolls back everything.
- [ ] `GET /api/boards` returns only boards where current user is owner or member, ordered by id, each with `role` and `owner: UserSummary`.
- [ ] `GET /api/boards/{id}` returns full board with `role`/`owner`; unknown board remains 404; non-member behavior is completed in Task 9 (temporarily check membership here if natural).
- [ ] Existing board tests updated for new response fields; new tests cover owner creation, list filtering for multiple users, and response shape (SHARE-1, SHARE-2).

**Verification:**
- [ ] Tests pass: BE (`BoardApiTest` etc. + new sharing tests)
- [ ] Build succeeds: BE
- [ ] Manual check: two users create boards; each sees only their own in `/api/boards`

**Dependencies:** Task 8a

**Files likely touched:**
- `…/kanban/board/BoardService.java`, `BoardDtos.java`
- `…/kanban/sharing/SharingService.java` (initial membership creation/lookup) or repository direct
- Tests: `…/board/BoardApiTest.java`, `…/sharing/BoardVisibilityApiTest.java`

**Estimated scope:** M (5-6 files)

## Task 9: Authorization guard and role enforcement on board/column/card endpoints

**Description:** Add `BoardAccess` (member/owner checks using `CurrentUser`) and enforce the approved role matrix on every existing board/column/card endpoint: non-members get 403, members cannot rename/delete boards or manage columns/WIP, members can change sort mode and work with cards; WIP rules stay in `placement/`.

**Acceptance criteria:**
- [ ] `BoardAccess` provides `requireMember`, `requireOwner` and role lookup; used by `BoardService` and `PlacementService` for all board/column/card operations, including board delete/rename, column create/update/delete, card create/edit/move/delete and board get.
- [ ] Role matrix matches `SPEC-sharing`: owner-only board rename/delete, column create/rename/delete, WIP limit changes; owner or member can change sort mode, create/edit/move/delete/reorder cards, and view board.
- [ ] Non-member authenticated requests return 403 `FORBIDDEN`; unknown resources return 404 `NOT_FOUND`; member attempts at owner-only actions return 403 and change nothing (SHARE-3, SHARE-6, SHARE-7, SHARE-8).
- [ ] Tests cover every role/endpoint combination and WIP invariants still hold; `ArchitectureTest` remains green.

**Verification:**
- [ ] Tests pass: BE (new `SharingAuthorizationTest` + updated board/column/card tests)
- [ ] Build succeeds: BE
- [ ] Manual check: member gets 403 renaming board or lowering WIP; member succeeds changing sort mode and moving a card

**Dependencies:** Tasks 8b, 3c

**Files likely touched:**
- `…/kanban/sharing/BoardAccess.java`, `SharingService.java`
- `…/kanban/board/BoardService.java`
- `…/kanban/placement/PlacementService.java`
- Tests: `…/sharing/SharingAuthorizationTest.java`, updated API tests

**Estimated scope:** M/L (6 files; note `PlacementService` covered by verify-placement in Task 16)

## Task 10: Member management API (list, add, remove, leave)

**Description:** Add member endpoints and rules: list members (owner first), owner adds a user by id from the full user list, owner removes a member, member leaves; duplicates/owner/unknown handling; owner cannot leave or be removed.

**Acceptance criteria:**
- [ ] `GET /api/boards/{id}/members` returns `MemberResponse` list (owner first, then display name/id) to owner and members.
- [ ] `POST /api/boards/{id}/members` (owner only) adds an existing registered user as `member`, returns 201; adding owner/existing member returns 409 `ALREADY_MEMBER`; unknown `userId` returns 400 `VALIDATION_FAILED`.
- [ ] `DELETE /api/boards/{id}/members/{userId}` (owner only) removes member (204); `DELETE /api/boards/{id}/members/me` (member) leaves (204); owner leave/removal returns 400 `VALIDATION_FAILED`; non-member gets 403; unknown membership returns 404.
- [ ] Tests cover all cases, role checks, board visibility changes after add/remove, and cascade on board delete (SHARE-4, SHARE-5, SHARE-9, SHARE-10 partial, SHARE-11, SHARE-12); auto-unassign behavior is completed in Task 15.

**Verification:**
- [ ] Tests pass: BE (`MemberApiTest` etc.)
- [ ] Build succeeds: BE
- [ ] Manual check: owner adds user; user sees board; owner removes; user's next request gets 403

**Dependencies:** Task 9

**Files likely touched:**
- `…/kanban/sharing/MemberController.java`, `SharingService.java`, `SharingDtos.java`
- `…/kanban/common/error/ErrorCode.java` (ALREADY_MEMBER/FORBIDDEN already added in 1a if present)
- Tests: `…/sharing/MemberApiTest.java`

**Estimated scope:** M (5 files)

## Checkpoint D: Back-end sharing complete (Tasks 8a-10)
- [ ] BE `./mvnw test` and `./mvnw verify` green; zero skipped tests
- [ ] Role matrix and member lifecycle proven via API; WIP/sort invariants unchanged
- [ ] No V1/V2/V3 migration edited; V4 applies on clean schema
- [ ] Floor review of the diff; review with Pedro before proceeding

## Task 11: Front-end sharing types/API + shared board list indicator

**Description:** Consume the sharing contract in the front end: add role/owner/member types and API functions, show owned and shared boards with a text/visual shared indicator and owner info on the board list, and update existing tests/fixtures for the new response fields.

**Impeccable steps (required):**
- Run `/impeccable context --target frontend/src/components/BoardList.tsx`; read `DESIGN.md` and the board list/board view surface brief.
- Use `/impeccable shape` only if the shared-board row needs a new surface pattern; otherwise update the existing surface brief with the shared badge/owner row treatment.
- Before closing: `/impeccable critique` on the board list, triage findings; `/impeccable audit` (advisory); screenshots at 320, 768, 1024 and 1440 light/dark under `.impeccable/review/sharing-list/` with README; `/impeccable polish`; `/impeccable document` if the shared badge/row adds new tokens or rules.

**Acceptance criteria:**
- [ ] Types/API include `BoardSummary`/`Board` `role`, `owner: User`, `MemberResponse`, member endpoints and user list; existing board/card fixtures compile and tests pass.
- [ ] Board list shows owned and shared boards; shared boards show a non-color-only text indicator (e.g. "Shared") and owner avatar/name; loading/error/empty states preserved.
- [ ] Tests cover shared/owned rendering, owner display, role fields in API calls, and update existing `BoardList`/`App` tests without weakening assertions (SHARE-14 partial).
- [ ] Impeccable steps completed and artifacts recorded (`.impeccable/review/sharing-list/`).

**Verification:**
- [ ] Tests pass: FE (`BoardList`/API tests + full suite)
- [ ] Build succeeds: FE (`typecheck`, `lint`, `build`)
- [ ] Manual check: owner adds a second user; second user's list shows the shared board with owner indicator
- [ ] Impeccable: critique/audit findings triaged; screenshots + README saved; `DESIGN.md` updated if needed

**Dependencies:** Tasks 8b, 10, 5

**Files likely touched:**
- `frontend/src/api/types.ts`, `frontend/src/api/boards.ts`, `frontend/src/api/sharing.ts` (new)
- `frontend/src/components/BoardList.tsx`, `BoardList.test.tsx`
- `frontend/src/App.test.tsx` (fixtures)
- `.impeccable/surfaces/*`, `.impeccable/review/sharing-list/README.md`

**Estimated scope:** M/L (≈6 files)

## Task 12: Front-end role-aware board controls (owner-only actions hidden for members)

**Description:** Use the board `role` to show/hide owner-only controls for members: board rename/delete, column create/edit/delete and WIP limit edits are owner-only; sort selector, card actions and assignment remain available to members. Server stays the authority; 403s surface with server message and re-sync.

**Impeccable steps (required):**
- Run `/impeccable context --target frontend/src/components/BoardView.tsx`; read `DESIGN.md` and the board view surface brief.
- Run `/impeccable shape` only if role indicators/controls need a new pattern; update the board view surface brief with role treatment.
- Before closing: `/impeccable critique` on board view as owner and member, triage findings; `/impeccable audit` (advisory); screenshots for owner/member states at 320, 768, 1024 and 1440 light/dark under `.impeccable/review/sharing-roles/` with README; `/impeccable polish`; `/impeccable document` if new tokens/components are added.

**Acceptance criteria:**
- [ ] Board header shows current role; owner sees rename/delete/column/WIP controls; member does not see them and still sees sort selector, card create/edit/move/delete and assignment controls.
- [ ] Any 403 from a stale/forbidden action shows the server message and re-syncs the board; client does not decide WIP/sort rules.
- [ ] Component tests cover owner vs member controls, sort access, 403 handling, and existing board/column/card tests updated for `role`/`owner` fields (SHARE-7, SHARE-8, SHARE-14).
- [ ] Impeccable steps completed and artifacts recorded (`.impeccable/review/sharing-roles/`).

**Verification:**
- [ ] Tests pass: FE (BoardView/BoardHeader/Column tests + full suite)
- [ ] Build succeeds: FE (`typecheck`, `lint`, `build`)
- [ ] Manual check: member view hides owner controls; member can sort and move cards; owner sees all controls
- [ ] Impeccable: critique/audit findings triaged; screenshots + README saved; `DESIGN.md` updated if needed

**Dependencies:** Tasks 11, 9

**Files likely touched:**
- `frontend/src/components/BoardView.tsx`, `BoardHeader.tsx`, `Column.tsx` (role props/conditional controls)
- Their tests
- `.impeccable/surfaces/*`, `.impeccable/review/sharing-roles/README.md`

**Estimated scope:** M/L (≈6 files)

## Task 13: Front-end members dialog (list/add/remove/leave flows)

**Description:** Build the board members dialog: list owner and members with avatars/display names/roles, owner add-member picker from all registered users excluding current members/owner, owner remove with confirmation (mentions clearing that member's assignments on this board), member leave with confirmation, owner has no leave control.

**Impeccable steps (required):**
- Run `/impeccable context --target frontend/src/features/sharing`; read `DESIGN.md` and create a new surface brief if the dialog is a new surface.
- Run `/impeccable shape` for the members dialog/add-member/remove/leave confirmation flows; write/update the surface brief under `.impeccable/surfaces/` in Operate mode.
- Before closing: `/impeccable critique` on the dialog and confirmation states, triage findings; `/impeccable audit` (advisory); screenshots at 320, 768, 1024 and 1440 light/dark (owner/member views, add picker, remove/leave confirmations, error state) under `.impeccable/review/sharing-members/` with README; `/impeccable polish`; `/impeccable document` for any new component/token rules.

**Acceptance criteria:**
- [ ] Members dialog lists owner + members with Avatar, display name and role; owner sees add-member picker (all users from `GET /api/users` excluding current owner/members), remove buttons with confirmation; member sees Leave board with confirmation; owner sees no leave/remove-self.
- [ ] Add/remove/leave call the API, show server errors (duplicate/unknown/403/400), refetch board list, board, members and user data; removed/left user is returned to board list when access is lost.
- [ ] Tests cover dialog rendering, owner add flow, duplicate/error handling, remove/leave confirmations, refresh/invalidation and role-specific controls (SHARE-4, SHARE-9, SHARE-10, SHARE-11, SHARE-14).
- [ ] Impeccable steps completed and artifacts recorded (`.impeccable/review/sharing-members/`).

**Verification:**
- [ ] Tests pass: FE (new sharing tests + full suite)
- [ ] Build succeeds: FE (`typecheck`, `lint`, `build`)
- [ ] Manual check: owner adds user, user leaves, owner removes user, assignments cleared after Task 15
- [ ] Impeccable: critique/audit findings triaged; screenshots + README saved; `DESIGN.md`/surface brief updated

**Dependencies:** Tasks 12, 10

**Files likely touched:**
- `frontend/src/features/sharing/MembersDialog.tsx` (new), `MembersDialog.test.tsx`
- `frontend/src/api/sharing.ts` hooks
- `frontend/src/components/BoardHeader.tsx` (open dialog), tests
- `.impeccable/surfaces/*`, `.impeccable/review/sharing-members/README.md`, `DESIGN.md`

**Estimated scope:** L (≈7 files)

## Checkpoint E: Sharing complete (Tasks 11-13)
- [ ] FE checks green; BE suite green; zero skipped tests
- [ ] Owner/member flows verified in browser; role controls and member dialog tested; Impeccable reviews recorded
- [ ] No unresolved P0/P1 Impeccable findings without Pedro's decision
- [ ] Floor review of the diff; review with Pedro before proceeding

---

# Phase 3: Assignment — single optional card assignee

## Task 14a: Assignment schema and Card entity relation (V5)

**Description:** Add `V5__card_assignment.sql` with nullable `cards.assignee_id` FK to `users` (`ON DELETE SET NULL`), add the nullable `assignee` relation to `Card`, and repository support for loading/mapping assignees.

**Acceptance criteria:**
- [ ] `V5__card_assignment.sql` adds nullable `assignee_id` with FK `ON DELETE SET NULL`; Flyway validates on clean schema; V1-V4 untouched.
- [ ] `Card` exposes nullable `assignee` getter and a controlled mutator/constructor path; no public setter for protected placement fields; `CardRepository` supports fetching cards with assignee summaries without N+1 where practical.
- [ ] Migration/repository tests verify null default, FK behavior, and existing card tests still pass.

**Verification:**
- [ ] Tests pass: BE (card repository/migration tests + existing suite)
- [ ] Build succeeds: BE
- [ ] Manual check: clean schema has nullable `assignee_id`; deleting a user sets it null (DB-level check if no user deletion endpoint)

**Dependencies:** Task 10 (sharing complete backend), Task 4 (users)

**Files likely touched:**
- `backend/src/main/resources/db/migration/V5__card_assignment.sql`
- `…/kanban/card/Card.java`, `CardRepository.java`
- Tests: `…/card/CardRepositoryTest.java`

**Estimated scope:** S/M (4 files)

## Task 14b: Card assignment API (create/edit assignee validation and response mapping)

**Description:** Add `assigneeId` to card create/edit requests, validate assignee membership through `sharing` inside the card write transaction, include `assignee: UserSummary | null` in card responses and full board responses, and keep move/reorder preserving assignee.

**Acceptance criteria:**
- [ ] `CreateCardRequest`/`UpdateCardRequest` accept optional nullable `assigneeId`; `PATCH` replaces all five editable fields (null clears); invalid unknown/non-member assignee returns 400 `VALIDATION_FAILED` and leaves card unchanged.
- [ ] `CardResponse` and `BoardResponse` cards include `assignee` as `UserSummary` or null; no private fields leak; owner and members are eligible assignees; move/reorder preserve assignee; assignment changes never affect position/WIP/sort (ASSIGN-1, ASSIGN-2, ASSIGN-3, ASSIGN-4, ASSIGN-7).
- [ ] Tests cover create/edit/set/clear, owner/member eligibility, non-member/unknown rejection, response mapping in board view, and move/reorder preservation.

**Verification:**
- [ ] Tests pass: BE (card assignment API tests + updated card/board tests)
- [ ] Build succeeds: BE
- [ ] Manual check: create card assigned to member, edit/clear assignee, move card and confirm assignee persists

**Dependencies:** Task 14a, Task 9

**Files likely touched:**
- `…/kanban/card/CardDtos.java`
- `…/kanban/placement/PlacementService.java` (create/update validation + response)
- `…/kanban/board/BoardService.java` (card response mapping)
- `…/kanban/sharing/BoardAccess.java` / `sharing` membership check helper
- Tests: `…/card/CardAssignmentApiTest.java`

**Estimated scope:** M/L (6 files; `PlacementService`/`Card` covered by verify-placement in Task 16)

## Task 15: Auto-unassign on member removal/leave + A1 concurrency race test

**Description:** Make member removal and leaving clear `assignee_id` on that board's cards in the same transaction as membership removal, and prove invariant A1 under concurrent assignment vs removal using a real-HTTP race test with the existing stress harness rules.

**Acceptance criteria:**
- [ ] Owner removing a member or a member leaving clears that user's assignments on that board's cards in the same transaction; other cards, positions, counts, limits and sort order unchanged; if removal fails, no assignment is cleared.
- [ ] Locking protocol documented and implemented so concurrent card assignment and member removal serialize on the membership row (or documented equivalent lock order), guaranteeing A1 after every committed operation.
- [ ] Integration tests cover remove/leave auto-unassign; a `stress`-tagged race test (same real HTTP/cookie/CSRF helper, unchanged thread/iteration counts where applicable) asserts no committed state leaves a removed member assigned (ASSIGN-5, ASSIGN-6).
- [ ] WIP invariants I1/I2/I3 still hold after every scenario.

**Verification:**
- [ ] Tests pass: BE (`./mvnw test`; `./mvnw verify` for stress race)
- [ ] Build succeeds: BE
- [ ] Manual check: assign card to member, remove member, board reload shows card unassigned; leave flow same
- [ ] Race test proven able to fail once by temporarily removing the lock/serialization, then restored (record evidence)

**Dependencies:** Task 14b

**Files likely touched:**
- `…/kanban/sharing/SharingService.java`, `BoardMemberRepository.java` (lock lookup)
- `…/kanban/card/CardRepository.java` (clear assignments/fetch)
- Tests: `…/sharing/MemberRemovalAssignmentTest.java`, `…/placement/AssignmentVsRemovalStressTest.java`

**Estimated scope:** M/L (5 files)

## Task 16: Formal placement verification update (verify-placement + statechart)

**Description:** Run the formal placement check after `PlacementService`/`Card` changes, review drift against the TLA+ model, update the model/coverage if the lock protocol changed (membership/board lock for assignment), read TLC results with the `statechart` skill, and move the sync commit only after confirming the model matches the code.

**Acceptance criteria:**
- [ ] `.agents/skills/verify-placement/scripts/check` runs; drift guard reviewed against changed `PlacementService`/`Card`/repository files; model updated if lock protocol or covered behavior changed.
- [ ] TLC result read via the `statechart` skill; I1, I2, I3 and NoDeadlock pass; any failure is reported with shortest path and not hidden/weakened.
- [ ] `model/sync-commit.txt` and coverage record in `.agents/skills/verify-placement/SKILL.md` updated to the committed code change only after model confirmation.
- [ ] `ArchitectureTest` still passes and no placement/WIP test was weakened; stress tests green under `./mvnw verify`.

**Verification:**
- [ ] Formal check: `.agents/skills/verify-placement/scripts/check` exit 0; statechart reading recorded
- [ ] Tests pass: BE-verify (`./mvnw verify`) including all stress tests
- [ ] Build succeeds: BE
- [ ] Manual check: none beyond formal check + architecture test

**Dependencies:** Tasks 9, 14b, 15

**Files likely touched:**
- `.agents/skills/verify-placement/model/PlacementConcurrency.tla` (if protocol changed)
- `.agents/skills/verify-placement/model/PlacementConcurrency.cfg` / `covered-files.txt` / `sync-commit.txt`
- `.agents/skills/verify-placement/SKILL.md` (coverage/sync record)

**Estimated scope:** S/M (3-4 files)

## Checkpoint F: Back-end assignment complete; formal check passed (Tasks 14a-16)
- [ ] BE `./mvnw verify` green including new stress race; zero skipped tests
- [ ] Assignment API, auto-unassign, A1 race and WIP invariants proven
- [ ] verify-placement check passes; model/sync commit reviewed with `statechart`
- [ ] Floor review of the diff; review with Pedro before proceeding

## Task 17: Front-end assignment types/API + card assignee display

**Description:** Update card types/API for `assignee` and `assigneeId`, and render the assignee on cards with Avatar (or initials fallback) plus display name as text; unassigned cards show none.

**Impeccable steps (required):**
- Run `/impeccable context --target frontend/src/components/Card.tsx`; read `DESIGN.md` and the board view surface brief.
- Update the board view surface brief with card assignee treatment (no new visual world); use `/impeccable shape` if a new card row pattern is introduced.
- Before closing: `/impeccable critique` on cards with/without assignee, triage findings; `/impeccable audit` (advisory); screenshots at 320, 768, 1024 and 1440 light/dark under `.impeccable/review/assignment-card/` with README; `/impeccable polish`; `/impeccable document` if new component/token rules are added.

**Acceptance criteria:**
- [ ] Types/API include `Card.assignee: User | null` and card input `assigneeId`; existing fixtures/tests compile and pass.
- [ ] Card displays assignee avatar/initials and display name as text with accessible name (not color-only); unassigned cards show no assignee mark; existing priority/due/overdue display unchanged (ASSIGN-7, ASSIGN-8 partial).
- [ ] Tests cover assigned/unassigned rendering, initials fallback, accessible name, and existing Card tests updated.
- [ ] Impeccable steps completed and artifacts recorded (`.impeccable/review/assignment-card/`).

**Verification:**
- [ ] Tests pass: FE (Card tests + full suite)
- [ ] Build succeeds: FE (`typecheck`, `lint`, `build`)
- [ ] Manual check: assigned card shows member avatar/name in both themes; unassigned shows none
- [ ] Impeccable: critique/audit findings triaged; screenshots + README saved; `DESIGN.md` updated if needed

**Dependencies:** Tasks 14b, 11

**Files likely touched:**
- `frontend/src/api/types.ts`, `frontend/src/api/cards.ts`
- `frontend/src/components/Card.tsx`, `Card.test.tsx`
- `.impeccable/surfaces/*`, `.impeccable/review/assignment-card/README.md`

**Estimated scope:** M (5 files)

## Task 18: Front-end assignee picker in card form + member refresh after sharing changes

**Description:** Add the Assignee select to card create/edit forms listing `Unassigned` plus current board members with avatars/display names, send `assigneeId`, and refresh board/member data after member add/remove/leave so removed members disappear and cards show unassigned.

**Impeccable steps (required):**
- Run `/impeccable context --target frontend/src/features/card/CardFormDialog.tsx`; read `DESIGN.md` and create/update the card form surface brief if needed.
- Run `/impeccable shape` for the assignee picker/empty state if it introduces a new form pattern; update surface brief.
- Before closing: `/impeccable critique` on the card form with picker, triage findings; `/impeccable audit` (advisory); screenshots at 320, 768, 1024 and 1440 light/dark (unassigned, member selected, removed-member refresh) under `.impeccable/review/assignment-picker/` with README; `/impeccable polish`; `/impeccable document` if new component/token rules are added.

**Acceptance criteria:**
- [ ] Card form lists `Unassigned` plus current board members (owner + members) with avatars/display names; sends `assigneeId` or null; edit prefills current assignee; server 400/403 errors shown.
- [ ] Member add/remove/leave invalidates/refetches board and members so picker and card assignees update without reload; removed member's former cards show unassigned (ASSIGN-8).
- [ ] Tests cover picker options, submit payloads, edit prefill, error display, refresh/invalidation after sharing changes; existing card form tests updated.
- [ ] Impeccable steps completed and artifacts recorded (`.impeccable/review/assignment-picker/`).

**Verification:**
- [ ] Tests pass: FE (CardFormDialog/BoardView tests + full suite)
- [ ] Build succeeds: FE (`typecheck`, `lint`, `build`)
- [ ] Manual check: assign member via form, remove member via members dialog, card becomes unassigned and picker no longer lists them
- [ ] Impeccable: critique/audit findings triaged; screenshots + README saved; `DESIGN.md`/surface brief updated

**Dependencies:** Tasks 17, 13, 15

**Files likely touched:**
- `frontend/src/features/card/CardFormDialog.tsx`, `CardForm.tsx` (or equivalent), tests
- `frontend/src/components/BoardView.tsx` (members query/invalidation)
- `frontend/src/api/sharing.ts` hooks
- `.impeccable/surfaces/*`, `.impeccable/review/assignment-picker/README.md`, `DESIGN.md`

**Estimated scope:** L (≈7 files)

## Checkpoint G: Assignment complete (Tasks 17-18)
- [ ] FE checks green; BE suite green; zero skipped tests
- [ ] Assignee display/picker and member-removal refresh verified in browser; Impeccable reviews recorded
- [ ] No unresolved P0/P1 Impeccable findings without Pedro's decision
- [ ] Floor review of the diff; review with Pedro before proceeding

---

# Phase 4: E2E, live verification and finish

## Task 19a: E2E auth harness and smoke spec migration

**Description:** Update Playwright global setup and helpers to create/authenticate test users and reset boards/users through the authenticated API with CSRF, and migrate the smoke spec to the logged-in baseline.

**Acceptance criteria:**
- [ ] `global-setup.ts` creates/resets test data through authenticated API calls (or a dedicated bootstrap flow) without weakening isolation; helpers sign up/login through real UI/API and store session/cookies/CSRF as needed.
- [ ] `smoke.spec.ts` passes against a fresh `e2e` profile backend; it asserts app identity, zero third-party requests, and authenticated board list baseline.
- [ ] `workers: 1` and real-browser driving remain; no test bypasses auth with test-only endpoints or disabled CSRF.
- [ ] Playwright config/metadata stays compatible with existing run conventions.

**Verification:**
- [ ] Tests pass: E2E (`smoke.spec.ts` with backend on `e2e` profile)
- [ ] Build succeeds: FE (`typecheck`, `lint`, `build`)
- [ ] Manual check: fresh backend starts empty; global setup logs in and smoke passes

**Dependencies:** Task 6 (auth UI), Task 3c

**Files likely touched:**
- `frontend/e2e/helpers.ts`, `frontend/e2e/global-setup.ts`
- `frontend/e2e/smoke.spec.ts`
- `frontend/playwright.config.ts` only if needed

**Estimated scope:** M (4 files)

## Task 19b: Migrate remaining E2E specs to authenticated flows

**Description:** Mechanically update main-flow, sorted, two-tab, keyboard and theme specs to authenticate through the new harness before driving the UI; keep existing assertions and flows intact.

**Acceptance criteria:**
- [ ] All existing E2E specs log in/authenticate with unique users/boards and pass against the fresh `e2e` backend.
- [ ] Existing WIP refusal, two-tab stale, sorted mode, keyboard drag and theme flows keep their assertions and real UI paths.
- [ ] No skipped tests, no widened waits/assertions; E2E suite green with `workers: 1`.

**Verification:**
- [ ] Tests pass: E2E (full existing suite)
- [ ] Build succeeds: FE (`typecheck`, `lint`, `build`)
- [ ] Manual check: none beyond E2E run

**Dependencies:** Task 19a

**Files likely touched:**
- `frontend/e2e/main-flow.spec.ts`, `sorted.spec.ts`, `two-tab.spec.ts`, `keyboard.spec.ts`, `theme.spec.ts`

**Estimated scope:** L (mechanical E2E migration, 5 files)

## Task 20: New V2 E2E specs: auth/profile, sharing, assignment

**Description:** Add end-to-end specs for the V2 user journeys: signup/login/logout/profile display name + avatar upload/remove; owner shares board with another user, member sees it, member works on cards, owner removes/leaves; card assignment and auto-unassign after member removal.

**Acceptance criteria:**
- [ ] Auth/profile spec covers signup, logout/login, display name edit, avatar upload/remove and profile screen navigation.
- [ ] Sharing spec covers owner creating board, adding a user from the list, second user seeing shared board, member changing sort/working cards, owner removing member and board disappearing for them; leave flow covered.
- [ ] Assignment spec covers assigning a member via card form, card showing avatar/name, member removal auto-unassigning and picker refresh.
- [ ] Specs create unique users/boards, clean up or isolate data, use real UI paths (API only for seeding/read-back), and pass on fresh `e2e` backend.

**Verification:**
- [ ] Tests pass: E2E (full suite including new V2 specs)
- [ ] Build succeeds: FE (`typecheck`, `lint`, `build`)
- [ ] Manual check: none beyond E2E run

**Dependencies:** Tasks 19b, 7, 13, 18

**Files likely touched:**
- `frontend/e2e/auth-profile.spec.ts` (new)
- `frontend/e2e/sharing.spec.ts` (new)
- `frontend/e2e/assignment.spec.ts` (new)
- `frontend/e2e/helpers.ts` (extend)

**Estimated scope:** L (≈4 files, substantial specs)

## Task 20b: Impeccable final V2 pass: critique, audit, polish, document

**Description:** Run the final Impeccable review across all V2 surfaces (auth/login/signup, header/profile/avatar, board list sharing indicators, role-aware board view, members dialog, card assignee display/picker) in Operate mode. Triage findings with Pedro; fix P0/P1 (and agreed P2/P3); update `DESIGN.md` and surface briefs; no new features.

**Impeccable steps (required):**
- Run `/impeccable context` for each new/changed surface and read `DESIGN.md` plus all updated `.impeccable/surfaces/` briefs.
- Run `/impeccable critique` on each V2 surface (or consolidated target), triage every finding (fix/decline with rationale recorded); run `/impeccable audit` on the whole app and record advisory findings triage per `CONSTRAINTS.md`.
- Capture final screenshots at 320, 768, 1024 and 1440 in light and dark for login/signup, profile, board list shared state, board view owner/member, members dialog and assignment states under `.impeccable/review/v2-final/` with a README naming each file.
- Run `/impeccable polish` on all touched surfaces; run `/impeccable document` to sync `DESIGN.md` with the final tokens/components; run the detector if available and record findings.

**Acceptance criteria:**
- [ ] All V2 surfaces reviewed with `critique` and `audit`; findings recorded and triaged with Pedro; no unresolved P0/P1.
- [ ] Final screenshots at 320, 768, 1024 and 1440 light/dark saved under `.impeccable/review/v2-final/` with README; visual check covers both themes and auth/member/assignment states.
- [ ] `polish` pass completed; `DESIGN.md` and surface briefs updated via `document`/edits; no new off-world visual language or token violations; no new suppressions/stubs.
- [ ] FE checks remain green after polish.

**Verification:**
- [ ] Tests pass: FE (`typecheck`, `lint`, `test`, `build`); BE unchanged/green
- [ ] Build succeeds: FE
- [ ] Manual check: live walkthrough of all V2 surfaces in light and dark at target widths
- [ ] Impeccable: artifacts, findings triage and DESIGN.md updates recorded

**Dependencies:** Tasks 7, 13, 18, 20

**Files likely touched:**
- `DESIGN.md`, `.impeccable/surfaces/*.md`
- Front-end components touched by accepted polish fixes (with tests)
- `.impeccable/review/v2-final/README.md` (gitignored runtime artifacts)

**Estimated scope:** M/L (review + targeted polish fixes)

## Checkpoint H: E2E suite green with V2 flows and Impeccable final pass complete (Tasks 19a-20b)
- [ ] Full E2E suite passes against a fresh `e2e` backend; zero skipped tests
- [ ] Impeccable final critique/audit/polish/document complete; findings triaged; screenshots + README recorded
- [ ] FE/BE checks green; no unresolved P0/P1 without Pedro's decision
- [ ] Floor review of the diff; review with Pedro before proceeding

## Task 21: Update `verify-kanban` scripts for auth/CSRF and doctor checks

**Description:** Update the live-verification skill tooling for the authenticated app: launch/doctor/api/browser helpers must handle signup/login sessions and CSRF cookies, doctor checks must verify auth baseline instead of expecting open `/api/boards` 200, and docs in SKILL.md must reflect the new baseline.

**Acceptance criteria:**
- [ ] `verify-kanban launch` starts isolated `e2e` backend + Vite as before; baseline readiness checks handle the login screen / auth endpoint without false failures.
- [ ] `verify-kanban api` supports authenticated requests (cookie jar, CSRF token bootstrap/header) and/or a login/signup helper, while still supporting public signup/login; doctor verifies auth flow, isolated DB, proxy and app identity.
- [ ] `verify-kanban browser` helpers work with login/signup and authenticated pages; SKILL.md baseline preconditions updated (no longer "no login/no seed data").
- [ ] Scripts are exercised against a live isolated instance (launch → doctor → smoke API/UI → stop) with no leftover processes/config files.

**Verification:**
- [ ] Manual check: launch/doctor pass with auth-aware checks; API signup/login/boards works through helper; browser can reach login/board list; stop cleans up
- [ ] Tests/checks: existing script syntax/help paths exercised; no untracked temporary Vite config left
- [ ] Build succeeds: no app build impact (scripts only); FE/BE suites still green

**Dependencies:** Task 20 (or at least 6/3c); do before 22a/22b

**Files likely touched:**
- `.agents/skills/verify-kanban/scripts/verify-kanban`
- `.agents/skills/verify-kanban/scripts/browser.mjs` (only if selectors/helpers need auth)
- `.agents/skills/verify-kanban/SKILL.md`

**Estimated scope:** M (3 files)

## Task 22a: Update `verify-kanban` feature map and add V2 feature recipes

**Description:** Update the maintained feature map for V2: baseline preconditions now include signup/login/CSRF; existing board/card/column/move/sorting recipes get login setup; add feature files for identity/profile, sharing and assignment with exact user paths, commands and proof artifact paths.

**Acceptance criteria:**
- [ ] `features/README.md` baseline preconditions and driving conventions reflect auth, profile, sharing and assignment; existing feature files updated with login preconditions/commands where needed.
- [ ] New feature files cover auth/signup/login/logout, profile screen/display name/avatar upload/remove, board sharing/member add/remove/leave/role visibility, and card assignment/auto-unassign, with literal artifact paths under `artifacts/<feature>/`.
- [ ] Each feature file follows the four-section contract and names exact `verify-kanban` commands/selectors/observable results.
- [ ] Feature map is consistent with updated scripts from Task 21 and UI labels from Tasks 6/7/11-13/17-18.

**Verification:**
- [ ] Manual check: read-through against running app/commands (or execute representative recipes); every new recipe has reachable entry points
- [ ] No app code change; FE/BE suites unaffected

**Dependencies:** Task 21, Tasks 6, 7, 13, 18

**Files likely touched:**
- `.agents/skills/verify-kanban/features/README.md`
- `.agents/skills/verify-kanban/features/boards.md`, `cards.md`, `columns-and-wip.md`, `move-and-wip.md`, `sorting.md`
- `.agents/skills/verify-kanban/features/identity-profile.md`, `sharing.md`, `assignment.md` (new)

**Estimated scope:** M/L (8 feature docs)

## Task 22b: Run live-app verification via `verify-kanban` and capture proof artifacts

**Description:** Launch the isolated app with `verify-kanban`, run doctor, drive the real V2 user journeys in headless Chromium and API read-back, capture proof artifacts under `artifacts/identity-profile/`, `artifacts/sharing/`, `artifacts/assignment/`, then stop and confirm cleanup.

**Acceptance criteria:**
- [ ] `verify-kanban launch` + `doctor` all PASS on an isolated instance (free ports if needed, separate `KANBAN_VERIFY_HOME`); no dev DB touched.
- [ ] Real browser journeys verified with screenshots + ARIA snapshots + second-view API read-back: signup/login/logout, profile name/avatar upload/remove, owner adds member → member sees shared board and works on cards → owner removes member → access lost, card assignment → member removal auto-unassign.
- [ ] Proof artifacts saved at literal feature-map paths under `artifacts/`; report includes exact commands and any unreachable path/precondition rather than skipping.
- [ ] `verify-kanban stop` cleans up processes/temp config; proof artifacts remain; no leftover servers.

**Verification:**
- [ ] Manual check: doctor PASS lines; browser/API proof captured; cleanup confirmed (`ss -ltn` shows no verification listeners left)
- [ ] Artifacts exist and are readable; no committed artifacts (gitignored)

**Dependencies:** Task 22a

**Files likely touched:**
- `artifacts/identity-profile/*` (gitignored proof)
- `artifacts/sharing/*`
- `artifacts/assignment/*`

**Estimated scope:** Verification task (no source edits unless a blocking bug requires a fix + regression test)

## Checkpoint I: Live-app verification proven (Tasks 21-22b)
- [ ] `verify-kanban` scripts and feature map updated and exercised
- [ ] Live proof artifacts captured for auth/profile, sharing and assignment; doctor passed; cleanup done
- [ ] Any bug found during live proof fixed with a regression test, not skipped
- [ ] Floor review; review with Pedro before proceeding

## Task 23a: Fold delta specs into `SPEC.md` (V2), extend traceability, update docs/constraints

**Description:** Update project source-of-truth docs to reflect the implemented V2 system: fold the three approved delta specs into `SPEC.md` as V2 (domain model, API contract, error codes, success criteria, out-of-scope), mark `spec/SPEC-*.md` status implemented, extend `tasks/traceability.md` with named tests for ID/SHARE/ASSIGN criteria, update `CONSTRAINTS.md` measured coverage numbers if improved, update `AGENTS.md`/`README.md` for login/users/Spring Security/fresh DB, and sync verify-placement coverage if needed.

**Acceptance criteria:**
- [ ] `SPEC.md` is V2: includes users/auth/profile, sharing/roles, assignment, updated tech stack/commands/structure/error codes, V2 success criteria (ID-*, SHARE-*, ASSIGN-*) and deferred/out-of-scope list; V1 criteria retained where still true.
- [ ] `spec/SPEC-identity.md`, `SPEC-sharing.md`, `SPEC-assignment.md` marked `Status: implemented`; `spec/capability-map.md` reflects completion.
- [ ] `tasks/traceability.md` maps every ID-*, SHARE-*, ASSIGN-* criterion to named passing tests (and retains V1 mapping), with no missing rows.
- [ ] `AGENTS.md`, `README.md`, `CONSTRAINTS.md` updated (single-user wording removed, Spring Security/fresh DB/login commands documented, measured coverage ratchet updated only if improved, no weakened rules).
- [ ] No secrets/suppressions/coverage exclusions added; docs match implemented behavior.

**Verification:**
- [ ] Manual check: review docs against running app/API contract and tests; grep for stale "single user/no login" claims
- [ ] Traceability spot-check: each new criterion names a real test that exists and passes
- [ ] FE/BE checks green (no code change expected)

**Dependencies:** Tasks 20b, 22b, 16

**Files likely touched:**
- `SPEC.md`, `spec/SPEC-*.md`, `spec/capability-map.md`
- `tasks/traceability.md`
- `AGENTS.md`, `README.md`, `CONSTRAINTS.md`
- `.agents/skills/verify-placement/SKILL.md` if sync commit/coverage needs final record

**Estimated scope:** L (documentation only, multiple files)

## Task 23b: Final audit (maintain verification + formal skills), full check run and archive V2 cycle (`tasks/archive/v2/`)

**Description:** Run the complete quality bar from a clean state, audit the full V2 diff for floor/security/skipped tests/coverage, explicitly run the two maintain-skill passes (both are user-invoked, `disable-model-invocation: true`, so they never run on their own) to audit the verification skills against the final V2 code, fix or report findings, and close the build cycle by archiving the V2 plan/todo.

**Acceptance criteria:**
- [ ] From clean checkout: BE `./mvnw clean verify` green including all stress tests; FE `npm ci`, `typecheck`, `lint`, `npm test -- --coverage`, `npm run build`, `npm run test:e2e` green; zero skipped tests.
- [ ] Coverage changed lines ≥ 80% (or project ratchets maintained/improved) with no exclusions; `ArchitectureTest` green; `verify-placement` check green and `statechart` result recorded; `verify-kanban` proof artifacts exist.
- [ ] `maintain-verification-skill` pass run explicitly: every `verify-kanban` feature file covered from source and exercised live; outcome (`clean` / `changed` / `blocked`) and run notes recorded; any map/harness drift fixed in its own PR or reported, product bugs reported not papered over.
- [ ] `maintain-formal-verification-skill` pass run explicitly: commits touching covered placement code read from the sync commit, model/harness/properties brought in line with the final code if needed, check rerun and proven able to fail on a deliberate break; outcome (`in sync` / `updated` / `bug` / `blocked`) and updated sync commit recorded.
- [ ] Security checks (`semgrep`, `osv-scanner`, `gitleaks`, floor guard) run where available and reported; no high/critical findings, no secrets, no suppressions/stubs/coverage exclusions; localhost bind only.
- [ ] `tasks/plan.md` and `tasks/todo.md` all tasks/checkpoints checked; then `git mv tasks/plan.md tasks/todo.md tasks/archive/v2/` (after final sign-off) and confirm current cycle paths are clear for next cycle.
- [ ] Final review with Pedro and recorded verification results (date, commands, real outputs).

**Verification:**
- [ ] Tests pass: full commands above with real results reported
- [ ] Build succeeds: BE + FE
- [ ] Manual check: `ss -ltn` localhost only; git status has no data/artifacts/secrets; archive move verified
- [ ] Manual check: both maintain-skill outcomes recorded with commands and real results (coverage, drift found, corrections shipped, break check)

**Dependencies:** Task 23a

**Files likely touched:**
- `tasks/archive/v2/plan.md`, `tasks/archive/v2/todo.md` (moved from `tasks/`)
- `.agents/skills/verify-kanban/` and `.agents/skills/verify-placement/` only if a maintain pass finds drift (corrections ship in their own PR, separate from product fixes)
- `CONSTRAINTS.md` only if measured numbers improve
- No product code expected unless a check exposes a bug (fix with regression test)

**Estimated scope:** M (verification + archive move)

## Checkpoint J: V2 complete (Tasks 23a-23b)
- [ ] Full quality bar green from clean checkout; all evidence recorded
- [ ] V2 specs folded into `SPEC.md`; traceability complete; docs updated
- [ ] Both maintain passes run explicitly with outcomes recorded (verification `clean`/`changed`/`blocked`; formal `in sync`/`updated`/`bug`/`blocked`)
- [ ] Cycle archived to `tasks/archive/v2/`; working tree clean except intended final changes
- [ ] Final review with Pedro
