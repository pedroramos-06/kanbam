# Implementation Plan: Users, Profiles, Board Sharing and Card Assignment (V2)

Source specs: `spec/SPEC-identity.md`, `spec/SPEC-sharing.md`, `spec/SPEC-assignment.md` (approved V2 delta specs), indexed by `spec/capability-map.md`. Original baseline: `SPEC.md` (V1). Quality bar: `CONSTRAINTS.md`.
Tasks are recorded in `tasks/todo.md` (default task list target, no external tracker). Check tasks off there; the index below has no checkboxes so the two files cannot drift.

## Overview

V2 replaces V1's single local user with real accounts and sessions, adds profiles with display names and avatars, lets board owners share boards with other registered users under an owner/member role split, and adds a single optional card assignee restricted to board members. The work follows the approved capability map order: `identity` → `sharing` → `assignment`, each delivered as vertical backend + frontend slices, followed by E2E migration, live verification through the updated `verify-kanban` skill, formal placement verification, and documentation/traceability updates. All V1 WIP, sorting and placement guarantees remain intact; `placement/` stays the only WIP/ordering authority.

## Architecture Decisions

Items marked **(plan)** are choices this plan adds where the approved delta specs are silent.

1. **Module order follows the approved map.** `identity` → `sharing` → `assignment`; each module's backend contract is proven with integration tests before its UI consumes it. Migrations are `V3__users.sql` (identity), `V4__board_sharing.sql` (sharing), `V5__card_assignment.sql` (assignment); V1/V2 migrations are never edited.
2. **Fresh database.** The approved V2 intent accepts a fresh DB. V4 alters `boards` and V5 alters `cards` on an empty schema; local `backend/data/` is deleted before running V2. Migrations are tested from a clean schema (context-load test with Flyway validate).
3. **Spring Security with server sessions and JSON APIs. (plan)** Add `spring-boot-starter-security` and test-scope `spring-boot-starter-security-test` (approved). Use BCrypt `PasswordEncoder`, an HTTP session (`JSESSIONID`, HttpOnly, SameSite=Lax, session fixation protection), and CSRF via `CookieCsrfTokenRepository` (`XSRF-TOKEN` cookie + `X-XSRF-TOKEN` header). `GET /api/auth/csrf` bootstraps the cookie. Authentication and access-denied failures are written by custom handlers in the existing `ErrorResponse` JSON shape (`UNAUTHENTICATED` 401, `FORBIDDEN` 403).
4. **Staged enforcement keeps every task green. (plan)** Tasks 1a-1b add identity persistence and auth endpoints while existing board endpoints stay temporarily open. Task 2 builds the authenticated test harness, Tasks 3a-3b migrate existing back-end tests to authenticated requests, and Task 3c flips the filter chain to require authentication on every `/api/**` endpoint except signup/login/csrf and adds 401 contract tests. No task leaves the suite red, and no test is weakened.
5. **Current user and authorization live in the service layer. (plan)** `identity` exposes a `CurrentUser` component reading the authenticated principal (user id) from the security context. `sharing` exposes a `BoardAccess` service (`requireMember`, `requireOwner`, role lookup) used by `BoardService` and `PlacementService`. Controllers stay rule-free and depend only on services/DTOs, preserving `ArchitectureTest`.
6. **Board ownership model matches the spec. (plan)** `boards.owner_id` points at the owner and `board_members` stores `(board_id, user_id, role)` including the single owner row (`role = owner`) and member rows. Board creation creates the board, default columns, and owner membership in one transaction; the owner row cannot be removed; no ownership transfer.
7. **Assignment eligibility and invariant A1. (plan)** `cards.assignee_id` is nullable; `Card` gains a nullable `assignee` relation. `PlacementService.createCard` and `updateCard` validate the assignee through `sharing` (must be the owner or a member of the card's board) inside the card write transaction. Member removal/leave deletes the membership row and clears that user's `assignee_id` on the board's cards in the same transaction. To keep A1 under concurrent assignment vs member removal, both paths serialize on the board membership row with a documented lock order (membership before card/column locks); Task 15 proves it with a race test and Task 16 updates the formal placement model if the lock protocol changed.
8. **Formal placement check is mandatory after `placement/` changes.** Tasks 9, 14b and 15 touch `PlacementService`/`Card`, so Task 16 runs `.agents/skills/verify-placement/scripts/check`, reads the result with the `statechart` skill, updates the TLA+ model/coverage/sync commit if the protocol changed, and only then moves `model/sync-commit.txt`. Stress thread/iteration counts stay unchanged.
9. **Avatar storage. (plan)** Uploads are validated by declared type and actual content (PNG/JPEG/WebP, non-empty, ≤ 2 MB) and stored under `backend/data/avatars/` with generated filenames; `avatar_key` stores only the filename. Replacing/removing deletes the old file. `GET /api/users/{id}/avatar` requires authentication and returns 404 when no uploaded avatar exists. Spring multipart limits are raised to allow the 2 MB file. Default avatars are rendered client-side (initials + palette color from a stable user-id hash) using `DESIGN.md` tokens in both themes.
10. **Front end without a router.** `App` keeps a small view state (`boards` | `board` | `profile`) plus `selectedBoardId`. Auth gate calls `GET /api/auth/me`; a 401 from any API call clears auth state and the query cache and returns to login/signup. The API client sends credentials and bootstraps/sends the CSRF token on mutations. Profile is a dedicated screen (not a dialog), reachable from the header on every authenticated view.
11. **Test harness strategy. (plan)** Back-end MockMvc tests use a shared auth helper that signs up/logs in a user, returns a session and applies CSRF on mutations; the HTTP `BoardApi` helper for stress tests gets a cookie jar and CSRF header so race requests stay real HTTP. Front-end tests stub `/api/auth/me` and use new required response fields; component tests that render features directly avoid the auth gate. E2E uses Playwright API/UI login helpers and unique users/boards per spec with `workers: 1` unchanged.
12. **Verification skills stay in sync.** Because the app gains login and new user-facing flows, Task 21 updates `verify-kanban` scripts (`api` cookie/CSRF support, doctor checks, launch baseline) and Tasks 22a-22b update its feature map and run live proof with artifacts. Task 16 updates `verify-placement` after covered code changes. Task 23a extends `tasks/traceability.md` and folds the implemented delta specs into `SPEC.md` (V2). Task 23b explicitly runs the two user-invoked maintain passes (`maintain-verification-skill` for a full source + live audit of every `verify-kanban` feature file, `maintain-formal-verification-skill` for a final "is the model still true to the code" sweep of `verify-placement`) and records each outcome; both skills are `disable-model-invocation: true`, so an agent must not assume they ran on their own.
13. **No new dependencies beyond approved Spring Security.** No router, no image library, no TOTP/OAuth library, no client state library. All versions remain pinned by the existing BOM/parent or exact package versions.
14. **Impeccable runs inside every front-end UI task. (plan)** The design skill for this project is Impeccable in `Operate` mode (per `AGENTS.md`), using `DESIGN.md` and `.impeccable/surfaces/*.md` as the visual contract. Each front-end UI task (Tasks 6, 7, 11, 12, 13, 17, 18) starts by loading the `impeccable` skill and running `/impeccable context` (with the target surface), reading `DESIGN.md` and the matching surface brief, and creating/updating a surface brief in `.impeccable/surfaces/` with `/impeccable shape` when a new surface is introduced (login/signup, profile, members dialog, assignee picker changes). Before closing the task it runs `/impeccable critique <target>` and `/impeccable audit <target>` (findings triaged and recorded; audit remains advisory per `CONSTRAINTS.md`), captures rendered proof at 320, 768, 1024 and 1440 in light and dark under `.impeccable/review/<task>/` with a short README (using `<skill-base-dir>/scripts/impeccable shot <page>` or Playwright fallback when the installed CLI has no `shot` subcommand), and runs `/impeccable polish <target>` on the touched surface. When new tokens/components/patterns are added (avatar colors, auth/profile/member/assignee components), run `/impeccable document` to update `DESIGN.md`. Task 20b runs the final V2 `critique`, `audit`, `polish` and `document` pass across all new surfaces before live verification. Runtime state and review screenshots stay in gitignored `.impeccable/`; surface briefs, `DESIGN.md` and `PRODUCT.md` stay tracked.

## Standing gate for every task

A task is done when its own acceptance criteria pass **and** all of these hold:

- The checks that exist run and are reported with real results (back end: `./mvnw test` from `backend/`; front end: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` from `frontend/`; stress tests with `./mvnw verify`; E2E with `npm run test:e2e` where applicable).
- Floor review of the diff (`CONSTRAINTS.md`): no new suppression comments, coverage exclusions, frozen architecture violations, stubs, skipped or deleted tests, or secrets.
- A test for the rule was written before or together with the change; no existing test weakened; stress thread/iteration counts unchanged.
- WIP invariants I1/I2/I3 and sorting semantics are unchanged; `placement/` remains the only WIP/ordering enforcer.
- Definition of Done: behavior verified at runtime where applicable, no dead code/debug output, no unrelated refactors.
- Front-end UI tasks follow the Impeccable steps named in Decision 14 and their task entry (`context`, `shape` where a new surface is introduced, `critique`, `audit`, rendered screenshots at 320/768/1024/1440 light/dark, `polish`, `document` where tokens/components change); findings are triaged and recorded, and no P0/P1 finding is left unresolved without Pedro's explicit decision.
- Pedro reviews the diff before merge.

## Task List

Details, acceptance criteria and verification for each task are in `tasks/todo.md`.

**Phase 1: Identity — accounts, sessions, profiles**
1a. Identity persistence and security foundation
1b. Auth API: signup, login, logout, csrf, me

*Checkpoint A: Auth API works; existing suite still green*

2. Back-end auth test harness (MockMvc sessions/CSRF, HTTP cookie jar)
3a. Migrate board/column/common API tests to authenticated requests
3b. Migrate card, placement stress and persistence tests to authenticated requests
3c. Enforce authentication on all `/api/**` + 401 contract tests

*Checkpoint B: Back-end auth enforced; full back-end suite green*

4. Profile and avatar API (display name, avatar upload/remove/serve, user list)
5. Front-end API client CSRF/session support + auth API/types/hooks
6. Front-end auth gate, login/signup screen, header/logout, 401 handling
7. Front-end profile screen and Avatar component (initials/color fallback)

*Checkpoint C: Identity complete (backend + frontend)*

**Phase 2: Sharing — board ownership, membership and roles**
8a. Sharing schema and membership model (V4, BoardMember, board owner relation)
8b. Board ownership and visibility API (owner row, filtered list, role/owner fields)
9. Authorization guard and role enforcement on board/column/card endpoints
10. Member management API (list, add, remove, leave)

*Checkpoint D: Back-end sharing complete*

11. Front-end sharing types/API + shared board list indicator
12. Front-end role-aware board controls (owner-only actions hidden for members)
13. Front-end members dialog (list/add/remove/leave flows)

*Checkpoint E: Sharing complete (backend + frontend)*

**Phase 3: Assignment — single optional card assignee**
14a. Assignment schema and Card entity relation (V5)
14b. Card assignment API (create/edit assignee validation and response mapping)
15. Auto-unassign on member removal/leave + A1 concurrency race test
16. Formal placement verification update (verify-placement + statechart)

*Checkpoint F: Back-end assignment complete; formal check passed*

17. Front-end assignment types/API + card assignee display
18. Front-end assignee picker in card form + member refresh after sharing changes

*Checkpoint G: Assignment complete (backend + frontend)*

**Phase 4: E2E, live verification and finish**
19a. E2E auth harness and smoke spec migration
19b. Migrate remaining E2E specs to authenticated flows
20. New V2 E2E specs: auth/profile, sharing, assignment
20b. Impeccable final V2 pass: critique, audit, polish, document

*Checkpoint H: E2E suite green with V2 flows and Impeccable final pass complete*

21. Update `verify-kanban` scripts for auth/CSRF and doctor checks
22a. Update `verify-kanban` feature map and add V2 feature recipes
22b. Run live-app verification via `verify-kanban` and capture proof artifacts

*Checkpoint I: Live-app verification proven*

23a. Fold delta specs into `SPEC.md` (V2), extend traceability, update docs/constraints
23b. Final audit (maintain verification + formal skills), full check run and archive V2 cycle (`tasks/archive/v2/`)

*Checkpoint J: V2 complete*

## Dependency Graph

```
1a ─ 1b ─┬─ 2 ─┬─ 3a ─┐
          │     ├─ 3b ─┼─ 3c ─┐
          │     └──────┘       │
          └─ 4 ────────────────┼─ 5 ─ 6 ─ 7
                               │
8a ─ 8b ─ 9 ─ 10 ──────────────┴─ 11 ─ 12 ─ 13
                    │
14a ─ 14b ─ 15 ─ 16 ─┴─ 17 ─ 18
                    │
19a ─ 19b ─ 20 ─ 20b ─ 21 ─ 22a ─ 22b ─ 23a ─ 23b
```

Implementation order is the task number order; every task's dependencies have a lower number. Sharing depends on identity being complete (Task 7 or at least 3c for backend work); assignment depends on sharing (Task 10) and identity (Task 4). Frontend sharing/assignment tasks depend on their backend slices.

## Parallelization

- **Safe to parallelize:** Tasks 4 (profile API) and 5 (frontend auth client) once 1b/3c contracts are fixed; frontend Task 11 can start after 8b fixes board response shape while 9-10 finish; Task 17 can start after 14b fixes card response shape while 15-16 finish.
- **Must stay sequential:** 1a → 1b → 2 → 3a/3b → 3c (security/test harness); 8a → 8b → 9 → 10; 14a → 14b → 15 → 16 (migrations and shared placement/membership code); 19a → 19b → 20; 21 → 22a → 22b.
- **Needs coordination:** Shared frontend types (`types.ts`, API clients) are edited by 5, 11, 17; keep each change additive and update test fixtures in the same task. `PlacementService` is touched by 9, 14b, 15; formal check in 16 covers all of them. `verify-kanban` scripts/map edits in 21/22a must stay consistent.
- One agent working in task order is the default; parallel work must not share files or the same test database.

## Risks and Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Auth/CSRF breaks the entire V1 test suite at once | High | Staged rollout: auth API open first (1a-1b), harness (2), test migrations while endpoints stay open (3a-3b), enforcement + 401 tests (3c); every task stays green |
| Race tests bypass auth or fail on CSRF/cookies | High | Extend `BoardApi` HTTP helper with a real session cookie jar and CSRF token; keep real HTTP and unchanged thread/iteration counts; assert 201/409 only |
| Concurrent assignment vs member removal leaves a removed member assigned (A1) | High | Serialize on the membership row in one transaction, documented lock order, dedicated race test (Task 15), update formal model/check (Task 16) |
| Deadlock introduced by new membership/board locks in `PlacementService` | High | Keep existing ascending-id column lock order; acquire membership lock before card/column locks; formal check plus stress tests; no lock-order changes without model review |
| Board owner duplication (`owner_id` vs owner membership row) drifts | Med | Create/delete together in one service transaction; tests assert exactly one owner row and matching `owner_id`; removal refuses owner |
| Non-member/role authorization leaks or is enforced only in UI | High | `BoardAccess` called in every service path; 403/404 tests for each endpoint and role; controllers hold no rules; ArchUnit still guards controller dependencies |
| CSRF/session bugs in frontend or Playwright | Med | Single `apiRequest` wrapper bootstraps `GET /api/auth/csrf`, sends `X-XSRF-TOKEN`, keeps credentials; tests for token bootstrap and 401/403 handling; E2E logs in through real UI/API |
| Avatar upload accepts spoofed type, oversize or path traversal | Med | Generated filenames only, validate content/type/size, 2 MB multipart limit, store only under `backend/data/avatars/`, delete old file, tests for every rejection |
| Password/user enumeration or secret leakage | High | BCrypt, generic `INVALID_CREDENTIALS` message for both cases, no password/hash in responses or logs, tests assert fields absent |
| Fresh DB migration alters existing tables; dev data lost | Med | Document deletion of `backend/data/`; Flyway validate on clean schema; no applied migration edited; V4/V5 explicitly approved exceptions |
| New required response fields break many frontend fixtures/typechecks | Med | Additive types updated with API tasks; update affected tests in same task; typecheck is part of every gate |
| Coverage ratchet (99.2% back end, 98.64% front end) drops | Med | Tests accompany each slice; no coverage exclusions/suppressions; update measured numbers only when improved |
| `verify-kanban` assumes no auth and breaks on 401 | Med | Task 21 updates launch/doctor/api/browser helpers for signup/login/CSRF before Task 22b runs proof; feature map updated in 22a |
| E2E specs share one back end and users/boards collide | Med | `workers: 1` unchanged; global setup creates/resets users and boards with authenticated API; each spec uses unique usernames/board names; cleanup via API |
| Profile initials color contrast or avatar broken in one theme | Low | Avatar component uses `DESIGN.md` palette tokens and stable user-id hash; component tests plus live proof in both themes |
| New V2 surfaces drift from the committed Operate world or ship without design review | Med | Decision 14: every front-end UI task runs Impeccable `context`, `shape` for new surfaces, `critique`, `audit`, screenshots at 320/768/1024/1440 light/dark, `polish` and `document`; Task 20b runs the final pass before live verification |
| `verify-placement` drift guard fails after placement changes | Med | Task 16 explicitly runs check, reviews changed files against model, updates model if protocol changed, reads result with `statechart`, moves sync commit only after confirmation |

## Spec Coverage

| Spec criteria | Proven in task(s) |
|---|---|
| ID-1, ID-2, ID-3, ID-4 | 1b (auth API tests) |
| ID-5 | 3c (401 on all V1 endpoints); 4 (profile/user endpoints) |
| ID-6, ID-7, ID-8, ID-10 | 4 (profile/avatar/user list tests); 5-7 (frontend) |
| ID-9 | 7 (Avatar component); 22b (live proof) |
| ID-11 | 1b (CSRF tests); 5 (client bootstrap/token tests); 22b |
| ID-12 | 4 (persistence tests), 3b (PersistenceTest auth), 22b |
| ID-13 | 6, 7 (frontend auth gate/profile screen tests); 20, 22b |
| SHARE-1, SHARE-2 | 8a, 8b |
| SHARE-3 | 9 (403/404 matrix) |
| SHARE-4, SHARE-5, SHARE-11 | 10 (member API tests); 13 (UI) |
| SHARE-6, SHARE-7, SHARE-8 | 9 (role matrix tests); 12 (UI controls) |
| SHARE-9, SHARE-10 | 10 (member remove/leave); 15 (auto-unassign + A1); 13 (UI) |
| SHARE-12 | 8a/8b (cascade/owner tests) |
| SHARE-13 | 3c, 9, 16 (regression + formal check) |
| SHARE-14 | 11, 12, 13; 20, 22b |
| ASSIGN-1, ASSIGN-2, ASSIGN-3, ASSIGN-4 | 14b (card API tests) |
| ASSIGN-5, ASSIGN-6 | 15 (auto-unassign + concurrency race) |
| ASSIGN-7 | 14b (response shape tests); 17 (frontend types/display) |
| ASSIGN-8 | 18 (picker/display tests); 20, 22b |
| ASSIGN-9 | 16 (formal check); every back-end task gate |
| V1 WIP-1..WIP-9, SORT-1..SORT-6, CRUD-1..CRUD-3, PERSIST-1 | 3a, 3b, 3c (all migrated and still green); 16 (formal) |
| V1 UI-1..UI-8, Q-1, Q-2 | 6-7, 11-13, 17-18 (UI tests + Impeccable passes); 19a-20 (E2E); 20b (final Impeccable pass); 22b (live); 23b (final audit) |

## Open Questions

None. The V2 intent, capability map and three module delta specs were approved by Pedro before this plan was written.

## Deferred Follow-ups

| Follow-up | Trigger |
|---|---|
| Add `HandlerMethodValidationException` handling if new constrained `@PathVariable`/`@RequestParam` parameters land | When first constrained method parameter is added in V2 |
| Add password change / reset flow | Only if a future V2+ spec adds it; out of scope now |
| Consider request rate limiting / lockout for login | Out of scope for localhost V2; revisit if deployed |
| Add user deletion/account closure | Out of scope; requires assignment/membership cleanup rules |
