# Kanban Board with Server-Enforced WIP Limits (V1)

Localhost Kanban app. Every column has a **hard WIP limit enforced by the server**: not through the UI, not from a second tab, not from a direct API call, not when two requests race for the last slot. There is no soft mode, warning mode, force flag or "over limit" state, in the API, the database or the UI.

Single user, no login, everything on `127.0.0.1`. Learning and portfolio project; the WIP rule is the hard, testable core.

## Source of truth

| File | Holds | Load when |
|---|---|---|
| `SPEC.md` | Rules, API contract, success criteria (IDs like `WIP-7`, `UI-3`) | A rule, error code or criterion is unclear |
| `CONSTRAINTS.md` | Quality bar, floor rules, exceptions | Before writing code, and before calling a task done |
| `tasks/plan.md` | Architecture decisions, task order, risks, spec coverage for the current cycle | Starting a task, or when the spec is silent |
| `tasks/todo.md` | Per-task acceptance criteria and verification for the current cycle; the only place tasks are checked off | Picking and closing a task |
| `tasks/traceability.md` | Every spec criterion mapped to a named test; extended per version, never archived | Checking that a criterion is covered |
| `tasks/archive/<version>/` | Closed cycles (`plan.md`, `todo.md`); read-only history | Looking up how an earlier version was built |
| `.agents/skills/verify-kanban/SKILL.md` | Live-app verification workflow: launch an isolated instance, doctor, drive Playwright/API flows, capture proof under `artifacts/`, clean up | Before declaring a user-facing change done, or when a change touches mapped behavior |
| `.agents/skills/verify-kanban/features/README.md` | Feature map and per-feature verification recipes for Kanban's user-facing flows | Before driving a mapped flow; update the map when a user-facing flow changes |
| `.agents/skills/verify-placement/SKILL.md` | TLA+ model and check for placement invariants I1/I2/I3 and deadlock freedom under concurrent placement transactions | Before declaring a change done when it touches `placement/`, the column/card locking repositories, or card/column placement mutators; read TLC results with the `statechart` skill; keep the model and check in sync with code changes |

Work in task-number order. Tasks marked `(plan)` in the current `tasks/plan.md` are proposals that Pedro approved as written: change them only by asking first.

**Task artifacts cover one build cycle.** When the final checkpoint is checked, close the cycle with `git mv tasks/plan.md tasks/todo.md tasks/archive/<version>/`. The current cycle always lives at `tasks/plan.md` and `tasks/todo.md`; never append a new feature's tasks to a closed cycle. Never overwrite a cycle that still has unchecked boxes: if a new plan collides with one, stop and ask. `tasks/traceability.md` stays at the top level and is extended, not archived. V1 is at `tasks/archive/v1/`.

## Stack

- **Back end:** Java 21, Maven wrapper, Spring Boot (Web, Validation, Data JPA), Flyway, H2 in file mode. Tests: JUnit 5, Spring Boot Test, MockMvc. Test-scope extras approved: ArchUnit (`archunit-junit5`), JaCoCo.
- **Front end:** Vite, React, TypeScript (`strict: true`), `@dnd-kit`, TanStack Query, Tailwind CSS, shadcn/ui on Radix primitives (vendored in `src/components/ui/`), `class-variance-authority`, `cn` (class merging — the approved replacement for `clsx` + `tailwind-merge`), `lucide-react`, `tw-animate-css`, `sonner`. Tests: Vitest + React Testing Library, Playwright. Approved extra: `@vitest/coverage-v8`.
- **Runtime:** back end `127.0.0.1:8080`, front end `localhost:5173`. Vite proxies `/api` to the back end (no CORS config).
- All versions pinned exactly (`pom.xml`, `package.json` + lockfile). Look up the Spring Boot version at scaffold time; do not guess "latest".
- No front-end router (not in the stack). The selected board lives in React state.

## Commands

```
# backend/
./mvnw spring-boot:run     # dev
./mvnw test                # fast loop, excludes `stress` tag, under 90 s
./mvnw verify              # CI/pre-merge, includes `stress` tests

# frontend/
npm ci
npm run dev
npm run typecheck          # tsc --noEmit
npm run lint
npm test
npm run build
npm run test:e2e           # needs the back end up on a fresh test DB
```

E2E uses Spring profile `e2e` (in-memory H2), so every back-end start is a fresh database.

## Layout

```
backend/src/main/java/com/example/kanban/
  board/ column/ card/   entity, repository, service, controller, DTOs per feature
  placement/             the ONLY place that enforces WIP + ordering
  common/error/          error codes, exception types, global handler
backend/src/main/resources/db/migration/   Flyway (never edit an applied one)
backend/src/test/java/…/architecture/      ArchitectureTest
backend/data/            H2 files, gitignored
frontend/src/{api,components,features,lib}/   client+hooks, UI, feature code, pure helpers
frontend/src/components/ui/                   vendored shadcn/ui primitives (generated, edited in place)
frontend/e2e/            Playwright specs
```

## Design system and visual rules

- `DESIGN.md` (repo root) is the visual contract: palette, type, spacing, radius, motion and component rules. `PRODUCT.md` is a pointer to `SPEC.md`, never a second product spec.
- The board view's direction contract is `.impeccable/surfaces/frontend-src-components-boardview-tsx.md` — Operate mode, the category standard, craft bar Linear/Height/Trello. Read it before changing board UI.
- Tokens live as CSS variables plus `@theme inline` in `frontend/src/index.css`, with a `:root` set and a `.dark` set. Components use token names, never raw hex or bare `slate-*` classes, and every colour must work in both themes.
- Icons come from `lucide-react`, imported per icon. An icon never carries meaning alone; it sits beside text (keeps `UI-2`, `UI-4` and `UI-5` true).
- Motion comes from `tw-animate-css` driven by Radix `data-state`, plus `@dnd-kit`'s own drag transforms. No JavaScript animation library. `prefers-reduced-motion` is honoured.
- Never put `layout`/`layoutId`-style reflow animation on a draggable card: `@dnd-kit` writes `transform` to the same element.
- The design skill for this project is Impeccable, used in `Operate` mode. `bolder`, `overdrive` and `delight` are out of scope here.
- Vendored `src/components/ui/` files pass the same `typecheck` and `lint` as hand-written code. A generated file that needs a suppression is a finding, not a reason to add one.
- In review, treat `src/components/ui/**` as vendored: check suppressions, secrets, accessibility and behaviour, not project style. `forwardRef`, function declarations and shadcn's file layout are expected there and are not findings.
- Impeccable is installed per machine (`npx impeccable install`). Its skill folder and `.impeccable/` runtime state are gitignored; `PRODUCT.md` and `DESIGN.md` are committed.

## The WIP core (read before touching card, column or placement code)

**Rule:** every change to a card's column or position, a column's `wipLimit`, or a column's card count goes through `placement/`. That includes column create/delete, card delete and board delete. Entities expose no public setters for column, position or `wipLimit`. Controllers hold no business rules. The front end never decides whether a move is allowed.

**Invariants, true after every committed operation:**
- I1: per column, `cardCount ≤ wipLimit`
- I2: positions in a column are exactly `0..n-1` (0 = top), no gaps, no duplicates
- I3: a card belongs to one column; moves stay inside one board

**Locking recipe:** one transaction → `PESSIMISTIC_WRITE` on the affected column row(s) in **ascending id order** → re-read count → check → write. Check-then-act outside the lock is not allowed. Configure the H2 lock timeout so waiting threads get a clean 409, not a timeout 500.

**No unique constraint on `(column_id, position)`**: re-indexing updates can violate it mid-statement. I2 is protected by the column lock plus the test invariant helper.

**Per-operation behavior**

| Operation | Behavior |
|---|---|
| Create card | Refuse at `count == limit`; append at bottom |
| Move to a different column | Refuse at `count == limit` |
| Reorder in same column | No WIP check; allowed in a full column, `custom` mode only |
| Edit card | No WIP effect; cannot change column or position |
| Delete card | Always allowed |
| Change limit | Refuse if `newLimit < count`; equal is allowed; raising always allowed |
| Create board | Board + `To Do` (10), `In Progress` (3), `Done` (10) in one transaction |

**Sorting is only a view.** It never changes `position`. `date`: due date ascending, no date last, ties by `position`. `priority`: urgent > high > medium > low, ties by `position`. The server returns cards already in view order; each card still carries its custom `position`.
- Sorted mode (`date`/`priority`): cross-column move allowed and lands at the bottom (`position` = target count), `targetIndex` ignored; same-column reorder refused with `REORDER_NOT_ALLOWED_WHILE_SORTED`.
- `custom` mode: cross-column move inserts at `targetIndex` in `0..count`; same-column move needs `targetIndex` in `0..count-1` (the final index).

## API contract details

Endpoints and error codes are in `SPEC.md` (API Contract). Changing contract, error codes or sort/tie-break semantics is "Ask first". Shape decisions the spec leaves open:

- `GET /boards` returns summaries (`id`, `name`, `sortMode`); `GET /boards/{id}` returns the full board.
- Create and PATCH of a card or column return the created/updated object. Only `POST /cards/{id}/move` returns the full board.
- `PATCH /cards/{id}` takes the same four editable fields as create and replaces all four.
- Unknown body properties (`columnId`, `position`, `force`, …) are ignored and proven harmless by tests (WIP-8).
- Unknown card/column/board in the path → 404 `NOT_FOUND`. Unknown `targetColumnId` in the body → 400 `VALIDATION_FAILED`.
- Error body: `status`, `code`, `message`, plus `columnId`, `limit`, `count` for WIP errors. Codes: `WIP_LIMIT_EXCEEDED` 409, `LIMIT_BELOW_CARD_COUNT` 409, `REORDER_NOT_ALLOWED_WHILE_SORTED` 409, `VALIDATION_FAILED` 400, `NOT_FOUND` 404.

Validation: board name 1–60, column name 1–40, card title 1–120 (all trimmed, required); description ≤ 2000; WIP limit integer 1–99; due date `yyyy-MM-dd`, optional; priority required (`low|medium|high|urgent`, UI defaults to `medium`). A card is overdue when due date < today's local date (not overdue on its due day).

## Project conventions

- **Java:** records for DTOs, constructor injection, feature packages, bean validation on request records, **no Lombok**. Business exceptions carry a typed error code and are mapped in one global handler.
- **TypeScript:** no `any`, function components with hooks, one component per file.
- **Naming:** JSON `camelCase`, enum values lowercase strings (`"urgent"`), DB tables/columns `snake_case`.
- **Migrations:** one per slice. `V1` = `boards` + `columns` (Task 5), `V2` = `cards` (Task 8). FKs use `ON DELETE CASCADE`; `wip_limit` has `CHECK` 1–99. No task alters an existing table; if one needs to, stop and ask.
- **Entity naming:** `Column` clashes with `jakarta.persistence.Column`, and `columns`/`position` may be SQL keywords. Verify on H2 and rename (e.g. `BoardColumn`, `board_columns`) if needed.
- **Front end behavior:** the client never sorts, never counts for rule decisions, never blocks a drop because a column looks full. It displays what the server returns, shows the server's `message` on rejection, and refetches after every failed move. Board delete lives in the board view (the list has no card counts for the confirmation).
- **Accessibility in UI:** `count/limit` in column headers; full state and priority/overdue marks must not be color-only; cards draggable by mouse and keyboard.

## Branches and PRs

`main` is protected: direct pushes and force-pushes are rejected. Every change lands through a PR that passes the five required checks (`Back end`, `Front end`, `End to end`, `Floor and secrets`, `Security`). There is no bypass, including for the repo owner.

- Branch from `main` as `<type>/<short-description>` (`chore/`, `feat/`, `fix/`, `refactor/`), keep it short-lived, and delete it after merge.
- Never force-push a shared branch; rebase or merge `main` into it instead.
- The GitHub ruleset is the source of truth. If it changes, update this section in the same change.

## Boundaries

**Always**
- Enforce WIP and ordering only in `placement/`, in one locked transaction.
- Validate all input on the server. Return the structured error shape with a stable `code`.
- Make schema changes through a new Flyway migration.
- Keep the server bound to `127.0.0.1`.
- After every back-end scenario in tests, assert I1 and I2 with the shared invariant helper.

**Ask first**
- Any dependency not in the stack above.
- Changing the DB engine.
- Changing the API contract, error codes, or sort/tie-break semantics.
- A schema change that alters existing tables.
- Changing CI, lint or test configuration.
- A plan decision marked `(plan)`, or anything the spec and plan are both silent on. Do not invent requirements.

**Never**
- Add an override, force flag, soft mode or "over limit" state anywhere.
- Enforce WIP only in the front end, or as check-then-act outside the lock.
- Let sorting modify custom order.
- Edit an applied Flyway migration.
- Commit `data/`, secrets or local config.
- Expose the server beyond localhost.
- Build anything in `SPEC.md` "Out of Scope".

## Constraints

* Read CONSTRAINTS.md before writing code. Do not weaken it to make a change pass.
* Before saying a task is done, run the commands in CONSTRAINTS.md that exist in the repo and report the real results. If a check fails, fix the code. Never add a suppression, skip a test or lower a threshold; stop and ask instead.
* Placement invariants I1/I2/I3 and deadlock freedom are formally checked by `.agents/skills/verify-placement/SKILL.md`: run its check before declaring a change done when it touches `PlacementService`, the column/card locking repositories, or placement mutators, read TLC results with the `statechart` skill, and keep the TLA+ model and check in sync with code changes.

## Test rules specific to this project

- `stress`-tagged concurrency tests run only under `./mvnw verify`. **Never lower their iteration or thread counts.**
- Stress and race tests accept only 201 and 409 outcomes; any 500 is a failure.
- A race test must be proven able to fail: remove the lock locally, confirm the test fails, restore (Task 11).
- The `ArchitectureTest` must be proven able to fail: add a temporary violating call, confirm failure, remove it (Task 10).
- Every WIP rule gets one "refused at limit" case and one "accepted at limit − 1" case in integration tests.
- Pure drop-target logic is unit-tested (jsdom cannot drive `@dnd-kit`); real dragging is proven only in Playwright (Tasks 31–32).

## Known risks to watch

| Risk | Watch for |
|---|---|
| H2 lock waits → 500 instead of 409 | Lock timeout config; run the create race before building on it |
| Deadlock on crossing moves (A→B and B→A) | Ascending-id locking; opposite-direction test in Task 14 |
| Stale tab leaves UI inconsistent | Every failed move ends with a refetch |
| Playwright browser download blocked | Network settings, or install browsers manually |
