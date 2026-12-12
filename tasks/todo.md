# Task List: Kanban Board with Server-Enforced WIP Limits (V1)

Source: `SPEC.md`, `CONSTRAINTS.md`. Plan and decisions: `tasks/plan.md`.

**Shorthand used below**
- `…/kanban/` = `backend/src/main/java/com/example/kanban/` (the test tree mirrors it under `backend/src/test/java/com/example/kanban/`).
- **BE** = `./mvnw test` run from `backend/`.
- **FE** = `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` run from `frontend/`.
- Spec IDs (WIP-1, UI-3, ...) point to `SPEC.md` Success Criteria.

**Standing gate (every task, on top of its own criteria):** checks that exist are run and reported with real results; Floor review of the diff (no new suppressions, coverage exclusions, stubs, skipped or deleted tests, secrets); rule test written before or with the change; Definition of Done (verified at runtime, no dead code or debug output, no unrelated refactors); Pedro reviews the diff before merge.

Sizes follow the skill scale (XS 1 file, S 1-2, M 3-5, L 5-8). Java feature slices create several small uniform files, so some M tasks are at the top of the range. Task 22a is the only L and sits above the range on purpose: it bundles the design contract, shadcn init, the font decision and Playwright so every later UI task inherits a fixed system instead of inventing one.

---

# Phase 1: Foundation

## Task 1: Back-end scaffold

**Description:** Create the `backend/` Spring Boot project (Java 21, Maven wrapper, Web, Validation, Data JPA, Flyway, H2, test starter), bound to `127.0.0.1:8080`, with H2 in file mode under `backend/data/` and Flyway owning the schema.

**Acceptance criteria:**
- [x] All versions are pinned exactly in `pom.xml`; the Spring Boot version was looked up at scaffold time, not guessed.
- [x] `./mvnw spring-boot:run` starts and listens on `127.0.0.1:8080` only; `backend/data/` is gitignored; JPA is set to validate, not generate, the schema.
- [x] A context-load test passes against in-memory H2 with no skipped tests.

**Verification:**
- [x] Tests pass: BE (`KanbanApplicationTests`)
- [x] Build succeeds: BE compiles clean (the spec has no separate back-end build command)
- [x] Manual check: start the app; `ss -ltn` shows `127.0.0.1:8080`, not `0.0.0.0:8080`

**Dependencies:** None

**Files likely touched:**
- `backend/pom.xml`, `backend/mvnw` and `backend/.mvn/` (generated)
- `backend/src/main/resources/application.yml`
- `…/kanban/KanbanApplication.java`
- `backend/src/test/java/com/example/kanban/KanbanApplicationTests.java`
- `.gitignore`

**Estimated scope:** M (generated wrapper and config files)

## Task 2: Error contract and global handler

**Description:** Build the one JSON error shape and the single global handler, so every later task returns errors the same way.

**Acceptance criteria:**
- [x] `ErrorCode` has the five spec codes with the spec's HTTP statuses (`WIP_LIMIT_EXCEEDED` 409, `LIMIT_BELOW_CARD_COUNT` 409, `REORDER_NOT_ALLOWED_WHILE_SORTED` 409, `VALIDATION_FAILED` 400, `NOT_FOUND` 404).
- [x] The response has `status`, `code`, `message` and the optional `columnId`, `limit`, `count` (omitted when absent).
- [x] Bean-validation failures, malformed JSON and type mismatches return 400 `VALIDATION_FAILED`; a `BusinessException` with `NOT_FOUND` returns 404.

**Verification:**
- [x] Tests pass: BE (MockMvc test against a test-only controller in `src/test`)
- [x] Build succeeds: BE
- [x] Manual check: none needed beyond the test

**Dependencies:** Task 1

**Files likely touched:**
- `…/kanban/common/error/ErrorCode.java`
- `…/kanban/common/error/BusinessException.java`
- `…/kanban/common/error/ErrorResponse.java`
- `…/kanban/common/error/GlobalExceptionHandler.java`
- `backend/src/test/java/com/example/kanban/common/error/GlobalExceptionHandlerTest.java` (with a test-only controller)

**Estimated scope:** M (5-6 files)

## Task 3: Front-end scaffold

**Description:** Create `frontend/` with Vite, React and strict TypeScript, Tailwind, the `/api` proxy to the back end, and the `typecheck`, `lint`, `test` and `build` scripts. Install only what this task needs; later tasks add `@dnd-kit` and Playwright when they use them.

**Acceptance criteria:**
- [x] `tsconfig` has `strict: true`; ESLint fails on `any` (`no-explicit-any` as error); all versions are pinned exactly with a lockfile.
- [x] Vite proxies `/api` to `http://127.0.0.1:8080`; Tailwind classes render in the dev server.
- [x] `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` all exist and pass, including one smoke test that renders `App`.

**Verification:**
- [x] Tests pass: FE (`App.test.tsx`)
- [x] Build succeeds: FE
- [x] Manual check: `npm run dev` opens on `localhost:5173`

**Dependencies:** None (can run in parallel with Tasks 1-2)

**Files likely touched:**
- `frontend/package.json`, `frontend/package-lock.json`
- `frontend/vite.config.ts`, `frontend/tsconfig.json`, ESLint config, Tailwind config (generated or small)
- `frontend/src/main.tsx`, `frontend/src/App.tsx`, `frontend/src/App.test.tsx`

**Estimated scope:** M (generated config files). The lint config becomes a spec-protected file once this task lands.

## Task 4: Coverage tooling (JaCoCo and `@vitest/coverage-v8`)

**Description:** Add the tools that produce the coverage reports named in `CONSTRAINTS.md`. Both additions are approved (they are outside the `SPEC.md` Tech Stack, so the approval is what lets them in).

**Acceptance criteria:**
- [x] The JaCoCo Maven plugin writes `backend/target/site/jacoco/jacoco.xml` when `./mvnw test` runs, with no `exclude` entries.
- [x] `@vitest/coverage-v8` writes `frontend/coverage/lcov.info` when `npm test -- --coverage` runs, with no exclusions.
- [x] Nothing beyond JaCoCo and `@vitest/coverage-v8` is added; neither config excludes any code from coverage.

**Verification:**
- [x] Tests pass: BE and FE
- [x] Build succeeds: FE
- [x] Manual check: both report files exist at the paths above

**Dependencies:** Tasks 1, 3

**Files likely touched:**
- `backend/pom.xml`
- `frontend/package.json`, `frontend/package-lock.json`
- `frontend/vite.config.ts` (or the Vitest config)

**Estimated scope:** S (4 files)

## Checkpoint A: Foundation (Tasks 1-4)
- [x] BE and FE both pass; both servers start on their documented ports
- [x] Back end is reachable only on `127.0.0.1`
- [x] Record back-end and front-end project coverage in the `CONSTRAINTS.md` "Measured, ratcheted" table
- [x] Floor review of the whole diff
- [x] Review with Pedro before proceeding

---

# Phase 2: Walking skeleton (boards)

## Task 5: Boards persistence (V1 migration, entities)

**Description:** Create the first Flyway migration for `boards` and `columns` and the JPA entities that map them. No endpoints yet.

**Acceptance criteria:**
- [x] `V1` creates `boards` (`sort_mode` defaults to `custom`) and `columns` (FK to board with `ON DELETE CASCADE`, `CHECK` of `wip_limit` 1 to 99); Hibernate schema validation passes on H2. Reserved-word clashes (`columns`, `position`, an entity named `Column`) are resolved here.
- [x] A repository test shows a board with columns persists and that deleting the board row removes its columns.
- [x] The database itself rejects `wip_limit` 0 and 100.

**Verification:**
- [x] Tests pass: BE (`BoardRepositoryTest`)
- [x] Build succeeds: BE
- [x] Manual check: start the app twice; Flyway applies V1 once and the second start validates cleanly

**Dependencies:** Task 1

**Files likely touched:**
- `backend/src/main/resources/db/migration/V1__boards_and_columns.sql`
- `…/kanban/board/Board.java`, `…/kanban/board/SortMode.java`
- `…/kanban/column/Column.java` (name may change to avoid the JPA clash)
- `…/kanban/board/BoardRepository.java`
- `backend/src/test/java/com/example/kanban/board/BoardRepositoryTest.java`

**Estimated scope:** M (6 files)

## Task 6: Boards API: create with default columns, list, get

**Description:** `POST /boards`, `GET /boards` and `GET /boards/{id}`. Creating a board also creates the three default columns in one transaction.

**Acceptance criteria:**
- [x] `POST /boards` validates `name` (required, trimmed, 1-60; otherwise 400 `VALIDATION_FAILED`) and creates `To Do` (10), `In Progress` (3), `Done` (10) in that order, atomically: a forced failure while creating the third column leaves no board behind (CRUD-3, CRUD-1).
- [x] `GET /boards` returns summaries (`id`, `name`, `sortMode`); `GET /boards/{id}` returns `sortMode` (default `custom`) and the columns in creation order, each with `cards: []` (SORT-1, partial).
- [x] An unknown board id returns 404 `NOT_FOUND` in the standard error shape.

**Verification:**
- [x] Tests pass: BE (`BoardApiTest`)
- [x] Build succeeds: BE
- [x] Manual check: `curl` the three endpoints against the running app

**Dependencies:** Tasks 2, 5

**Files likely touched:**
- `…/kanban/board/BoardService.java`
- `…/kanban/board/BoardController.java`
- `…/kanban/board/BoardDtos.java` (records)
- `backend/src/test/java/com/example/kanban/board/BoardApiTest.java`

**Estimated scope:** M (4 files)

## Task 7: Boards UI: typed client, list and create

**Description:** The first slice through the UI: a typed API client, TanStack Query hooks, and a board list with a create form.

**Acceptance criteria:**
- [x] The client turns any non-2xx JSON response into an `ApiError` carrying `code`, `message` and the optional `columnId`, `limit`, `count`; unit-tested.
- [x] The board list shows `GET /api/boards`; the create form posts a name (1-60) and the new board appears; a server 400 shows an inline message.
- [x] With both servers running, a board created in the browser is still there after a page reload.

**Verification:**
- [x] Tests pass: FE (`BoardList.test.tsx`, `client.test.ts`, fetch mocked)
- [x] Build succeeds: FE
- [x] Manual check: create a board in the browser, reload, restart the back end, reload again

**Dependencies:** Tasks 3, 6

**Files likely touched:**
- `frontend/src/api/types.ts`, `frontend/src/api/client.ts`, `frontend/src/api/boards.ts`
- `frontend/src/components/BoardList.tsx`, `frontend/src/components/BoardList.test.tsx`
- `frontend/src/App.tsx`

**Estimated scope:** M (6 small files)

## Checkpoint B: Walking skeleton (Tasks 5-7)
- [x] BE and FE both pass
- [x] The browser talks to the back end through the Vite proxy; error shape is parsed by the client
- [x] Review the migration (V1) and the DTO shapes with Pedro: these are hard to change later
- [x] Review with Pedro before proceeding

---

# Phase 3: WIP core on the server

## Task 8: Cards persistence and invariant helper (V2 migration)

**Description:** Add the `cards` table and entity, and the shared test utility that asserts invariants I1 and I2 for every column. Every later integration and stress test calls this helper (WIP-9).

**Acceptance criteria:**
- [x] `V2` creates `cards` on top of V1 without editing it (FK to column with `ON DELETE CASCADE`; no unique constraint on `(column_id, position)`); deleting a column row removes its cards.
- [x] `Card` exposes no public setter for column or position; `Priority` has `low`, `medium`, `high`, `urgent`.
- [x] The invariant helper passes on valid data and throws on each of: count above limit, a position gap, a duplicate position, each shown by its own test.

**Verification:**
- [x] Tests pass: BE (`CardRepositoryTest`, `InvariantAssertionsTest`)
- [x] Build succeeds: BE
- [x] Manual check: none needed beyond the tests

**Dependencies:** Task 5

**Files likely touched:**
- `backend/src/main/resources/db/migration/V2__cards.sql`
- `…/kanban/card/Card.java`, `…/kanban/card/Priority.java`, `…/kanban/card/CardRepository.java`
- `backend/src/test/java/com/example/kanban/support/InvariantAssertions.java` and its test

**Estimated scope:** M (6 files)

## Task 9: Create card with WIP check under lock

**Description:** `POST /columns/{columnId}/cards`, implemented in the new `placement/` package: one transaction, pessimistic write lock on the column row, re-read the count, check, then append at the bottom.

**Acceptance criteria:**
- [x] With room, the card is created at `position = previous count`; at the limit the response is 409 `WIP_LIMIT_EXCEEDED` with `columnId`, `limit` and `count`, and no card exists afterwards (WIP-1); at limit minus 1 it succeeds (WIP-4).
- [x] Validation per spec (title 1-120 trimmed, description up to 2000, `dueDate` as `yyyy-MM-dd`, priority required) returns 400 `VALIDATION_FAILED`; unknown column returns 404.
- [x] Extra body properties such as `force` or `position` are ignored: the card still lands at the bottom and the limit still holds (WIP-8).
- [x] The invariant helper runs after every scenario (WIP-9).

**Verification:**
- [x] Tests pass: BE (`CardCreateApiTest`: one refused-at-limit and one accepted-at-limit-minus-1 case)
- [x] Build succeeds: BE
- [x] Manual check: `curl` four creates into `In Progress` (limit 3); the fourth returns 409

**Dependencies:** Tasks 2, 6, 8

**Files likely touched:**
- `…/kanban/placement/PlacementService.java`
- `…/kanban/column/ColumnRepository.java` (locking query)
- `…/kanban/card/CardController.java`, `…/kanban/card/CardDtos.java`
- `backend/src/test/java/com/example/kanban/card/CardCreateApiTest.java`

**Estimated scope:** M (5 files)

## Task 10: Architecture guard (ArchUnit)

**Description:** Add the `ArchitectureTest` that `CONSTRAINTS.md` names, so the "only `placement/` changes these things" rule is enforced from here on. `archunit-junit5` (test scope) is approved.

**Acceptance criteria:**
- [x] `ArchitectureTest` lives in `backend/src/test/java/com/example/kanban/architecture/`, runs inside `./mvnw test`, and passes on current code; no frozen rules or violation store.
- [x] Rule 1: only classes in `placement` may call the methods that change a card's column or position or a column's `wipLimit`. Rule 2: controllers depend on no repositories or entity classes.
- [x] Rule 3: only classes in `placement` may call `ColumnRepository.findByIdForUpdate`; called outside a placement transaction the lock is acquired and released immediately, which is check-then-act. Rule 4: only classes in `placement` may construct `Card`, since the constructor sets `column` and `position` (production code only; test classes are excluded from this rule).
- [x] Each of the four rules is shown to fail: temporarily add a violating call, watch the test fail, remove it (reported in the task summary, not committed).

**Verification:**
- [x] Tests pass: BE (`ArchitectureTest`)
- [x] Build succeeds: BE
- [x] Manual check: the temporary-violation run described above

**Dependencies:** Task 9

**Files likely touched:**
- `backend/pom.xml` (test-scope dependency)
- `backend/src/test/java/com/example/kanban/architecture/ArchitectureTest.java`
- Entity mutator naming or visibility if the rule needs it (`Card.java`, `Column.java`)

**Estimated scope:** S (3 files)

## Task 11: Concurrency harness and create-vs-create race

**Description:** Build the reusable thread-and-latch harness, wire up the `stress` tag, and prove that N parallel creates for the last open slot yield exactly one success. This validates the locking approach on H2 early.

**Acceptance criteria:**
- [x] `ConcurrencySupport` releases N tasks together through a latch and returns each outcome; the chosen thread and iteration counts are named constants that later tasks do not lower.
- [x] A `stress`-tagged test: one free slot, N competing creates, repeated for many iterations; every iteration has exactly one 201, all others 409 `WIP_LIMIT_EXCEEDED`, no other outcome (no 500 or timeout), final count equals the limit, invariant helper passes (WIP-7, create vs create).
- [x] `./mvnw test` excludes `stress`; `./mvnw verify` runs it; H2 lock timeout is configured.
- [x] One-time proof the test can fail: remove the lock locally, confirm the test fails, restore it (reported, not committed).

**Verification:**
- [x] Tests pass: BE, then `./mvnw clean verify` (from `backend/`; `clean` matters, because IDE-compiled classes can hide javac differences)
- [x] Build succeeds: `./mvnw clean verify`
- [x] Manual check: the lock-removal run described above

**Dependencies:** Task 9

**Files likely touched:**
- `backend/pom.xml` (test groups for `test` and `verify`)
- `backend/src/main/resources/application.yml` (H2 lock timeout)
- `backend/src/test/java/com/example/kanban/support/ConcurrencySupport.java`
- `backend/src/test/java/com/example/kanban/placement/CreateVsCreateStressTest.java`

**Estimated scope:** M (4 files). The `pom.xml` test configuration is a review item for Pedro.

## Task 12: Move card to a different column (custom mode)

**Description:** `POST /cards/{id}/move` for a different target column: lock both columns in ascending id order, re-read the target count, refuse if full, re-index both columns, return the full updated board.

**Acceptance criteria:**
- [x] A move into a column with room inserts at `targetIndex` (omitted means bottom; valid range `0..count`), re-indexes source and target (I2) and returns the full board; limit minus 1 succeeds (WIP-4).
- [x] A move into a full column returns 409 `WIP_LIMIT_EXCEEDED`; the card and every position are unchanged (WIP-2).
- [x] Invalid `targetIndex`, unknown `targetColumnId` and a cross-board move return 400 `VALIDATION_FAILED`; an unknown card returns 404; extra body properties are ignored (WIP-8).

**Verification:**
- [x] Tests pass: BE (`CardMoveApiTest`, invariant helper after every scenario)
- [x] Build succeeds: BE (includes `ArchitectureTest`)
- [x] Manual check: `curl` a move into a full column and read the 409 body

**Dependencies:** Tasks 9, 10

**Files likely touched:**
- `…/kanban/placement/PlacementService.java`
- `…/kanban/card/CardController.java`, `…/kanban/card/CardDtos.java` (`MoveCardRequest`)
- `…/kanban/card/CardRepository.java`
- `backend/src/test/java/com/example/kanban/card/CardMoveApiTest.java`

**Estimated scope:** M (5 files)

## Task 13: Reorder card within a column (custom mode)

**Description:** The same `move` endpoint when the target is the card's own column: no WIP check, allowed even in a full column, taken under the column lock so positions stay contiguous.

**Acceptance criteria:**
- [x] Reordering in a full column succeeds; final positions are `0..n-1` and the other cards keep their relative order (WIP-5).
- [x] A missing `targetIndex`, or one outside `0..count-1`, returns 400 `VALIDATION_FAILED` and changes nothing.
- [x] Reordering never changes any column's count or limit.

**Verification:**
- [x] Tests pass: BE (`CardReorderApiTest`)
- [x] Build succeeds: BE
- [x] Manual check: reorder in `In Progress` while it is full

**Dependencies:** Task 12

**Files likely touched:**
- `…/kanban/placement/PlacementService.java`
- `backend/src/test/java/com/example/kanban/card/CardReorderApiTest.java`

**Estimated scope:** S (2 files)

## Task 14: Race tests: move vs move, create vs move, reorder vs reorder

**Description:** Finish WIP-7 for the move paths and prove I2 survives concurrent reorders. All `stress`-tagged.

**Acceptance criteria:**
- [x] Move vs move: one free slot in the target, N competing moves, exactly one succeeds, the rest 409; includes opposite-direction moves (A to B and B to A at once) to catch deadlocks.
- [x] Create vs move: one free slot, a mix of creates and moves, exactly one succeeds, the rest 409; final count equals the limit.
- [x] Reorder vs reorder in one column: no failures, and positions are exactly `0..n-1` afterwards; invariant helper passes in every iteration.

**Verification:**
- [x] Tests pass: `./mvnw verify` (from `backend/`)
- [x] Build succeeds: `./mvnw verify`
- [x] Manual check: none; thread and iteration counts are not lowered from Task 11

**Dependencies:** Tasks 11, 12, 13

**Files likely touched:**
- `backend/src/test/java/com/example/kanban/placement/MoveVsMoveStressTest.java`
- `backend/src/test/java/com/example/kanban/placement/CreateVsMoveStressTest.java`
- `backend/src/test/java/com/example/kanban/placement/ReorderStressTest.java`

**Estimated scope:** M (3 files)

## Checkpoint C: WIP core proven (Tasks 8-14)
- [x] `./mvnw verify` is green including every `stress` test; zero skipped tests
- [x] WIP-1, WIP-2, WIP-4, WIP-5, WIP-7 (create and move), WIP-8 and WIP-9 each have a named passing test
- [x] `ArchitectureTest` passes
- [x] Pedro reads `PlacementService` and confirms there is no check-then-act outside the lock
- [x] Floor review of the whole diff
- [x] Review with Pedro before proceeding

---

# Phase 4: Rest of the API

## Task 15: Column edit: rename and WIP limit, with limit-vs-create race

**Description:** `PATCH /columns/{id}` for `name` and `wipLimit`. Limit changes run in `placement/` under the column lock.

**Acceptance criteria:**
- [x] `name` is 1-40 trimmed; `wipLimit` is an integer 1-99 (0, 100, 1.5, a string all return 400 `VALIDATION_FAILED`); raising is always allowed; a new limit equal to the count succeeds (WIP-4).
- [x] A new limit below the count returns 409 `LIMIT_BELOW_CARD_COUNT` and the old limit remains (WIP-3).
- [x] `stress` test with one free slot: exactly one limit-lowering request (to the current count) races N minus 1 creates; either the lowering wins and every create is refused, or one create wins and the lowering is refused; I1 holds (WIP-7). A single lowering is used because several identical lowerings could all validly succeed.

**Verification:**
- [x] Tests pass: BE, then `./mvnw verify`
- [x] Build succeeds: BE
- [x] Manual check: `curl` a limit below the count and read the 409 body

**Dependencies:** Tasks 9, 11

**Files likely touched:**
- `…/kanban/placement/PlacementService.java`
- `…/kanban/column/ColumnController.java`, `…/kanban/column/ColumnDtos.java`
- `backend/src/test/java/com/example/kanban/column/ColumnPatchApiTest.java`
- `backend/src/test/java/com/example/kanban/placement/LimitVsCreateStressTest.java`

**Estimated scope:** M (5 files)

## Task 16: Column create and delete

**Description:** `POST /boards/{boardId}/columns` and `DELETE /columns/{id}` (cascade). Both go through `placement/`.

**Acceptance criteria:**
- [x] Create validates name (1-40 trimmed) and `wipLimit` (integer 1-99, required; there is no "unlimited"); the new column is last in creation order; unknown board returns 404 (CRUD-1).
- [x] Delete removes the column and its cards; other columns' cards and positions are untouched; unknown id returns 404 (CRUD-2, I2).
- [x] Extra body properties are ignored (WIP-8).

**Verification:**
- [x] Tests pass: BE (`ColumnCreateDeleteApiTest`, 17 tests; full suite 121 tests, 0 failures)
- [x] Tests pass: `./mvnw verify` (`DeleteColumnStressTest`: concurrent deletes of one column yield one 204 and the rest 404, never a 500; proven able to fail by removing the lock)
- [x] Build succeeds: BE (includes `ArchitectureTest`)
- [x] Manual check: delete a column that holds cards and `GET` the board (curl against a temp file DB: create 201, delete 204, board shows the column and its card gone)

**Dependencies:** Task 15

**Files likely touched:**
- `…/kanban/placement/PlacementService.java`
- `…/kanban/column/ColumnController.java`, `…/kanban/column/ColumnDtos.java`
- `backend/src/test/java/com/example/kanban/column/ColumnCreateDeleteApiTest.java`

**Estimated scope:** M (4 files)

## Task 17: Card edit and delete

**Description:** `PATCH /cards/{id}` (replaces title, description, dueDate, priority) and `DELETE /cards/{id}`. Delete runs in `placement/` and re-indexes the column.

**Acceptance criteria:**
- [x] Edit validates like create and cannot change column or position; `columnId`, `position` and other extra properties in the body are ignored (WIP-8); unknown id returns 404.
- [x] Delete removes the card and leaves positions exactly `0..n-1` (CRUD-2, I2).
- [x] After deleting a card from a full column, creating into that column succeeds again.

**Verification:**
- [x] Tests pass: BE (`CardEditDeleteApiTest`, 16 tests; full suite 137 tests, 0 failures; `./mvnw verify` green including all 10 `stress` tests, with `DeleteCardStressTest` covering the delete-vs-append race)
- [x] Build succeeds: BE (includes `ArchitectureTest`)
- [x] Manual check: against the running app, PATCH a middle card with `columnId`/`position` in the body (ignored, still in place) and DELETE it; `GET` the board shows the remaining two cards at positions 0 and 1

**Dependencies:** Task 9

**Files likely touched:**
- `…/kanban/placement/PlacementService.java`
- `…/kanban/card/CardController.java`, `…/kanban/card/CardDtos.java`
- `backend/src/test/java/com/example/kanban/card/CardEditDeleteApiTest.java`

**Estimated scope:** M (4 files)

## Task 18: Board rename and delete

**Description:** `PATCH /boards/{id}` for `name` only (sort mode comes in Task 19) and `DELETE /boards/{id}` with cascade, run in `placement/`.

**Acceptance criteria:**
- [x] Rename validates 1-60 trimmed; unknown id returns 404.
- [x] Delete removes the board, its columns and its cards; a later `GET` returns 404 (CRUD-2).

**Verification:**
- [x] Tests pass: BE (`BoardEditDeleteApiTest`, 10 tests; `DeleteBoardStressTest`, 3 stress tests; full suite 160 tests, 0 failures, 0 skipped; `./mvnw verify` green)
- [x] Build succeeds: BE (includes `ArchitectureTest`)
- [x] Manual check: delete a board with cards and `GET /boards` (temp file DB: delete 204, list empty, `GET` deleted board 404)

**Dependencies:** Tasks 6, 16, 17

**Files likely touched:**
- `…/kanban/board/BoardService.java`, `…/kanban/board/BoardController.java`, `…/kanban/board/BoardRepository.java`
- `…/kanban/placement/PlacementService.java`
- `backend/src/test/java/com/example/kanban/board/BoardEditDeleteApiTest.java`
- `backend/src/test/java/com/example/kanban/placement/DeleteBoardStressTest.java`

**Estimated scope:** M (4 files)

## Task 19: Sort modes and view order

**Description:** Accept `sortMode` in `PATCH /boards/{id}` and return each column's cards already in the active view order, while custom `position` is never modified by sorting.

**Acceptance criteria:**
- [x] Unit tests for the comparators: `date` is due date ascending with no-date cards last, `priority` is urgent, high, medium, low, ties by custom `position` in both (SORT-2, SORT-3).
- [x] `GET /boards/{id}` returns each column's cards in the active view order, each card still carrying its custom `position`; `sortMode` is stored per board, defaults to `custom` and an invalid value returns 400 (SORT-1).
- [x] Switching modes repeatedly leaves every card's custom `position` unchanged in the database (SORT-4).

**Verification:**
- [x] Tests pass: BE (`CardViewOrderTest` 5 tests, `SortModeApiTest` 8 tests; full suite 160 tests, 0 failures, 0 skipped; `./mvnw verify` green including all 13 `stress` tests)
- [x] Build succeeds: BE (includes `ArchitectureTest`)
- [x] Manual check: `curl` the board in each mode with mixed due dates and priorities (temp file DB): `date` gave earlier/tie/later/no-date with positions 2/3/0/1; `priority` gave urgent/high/low/low with the low tie in position order; `custom` restored 0/1/2/3. Positions never changed.
- [x] Note: `PATCH /boards/{id}` is a partial update (`name` and/or `sortMode`, at least one required), so a rename in one tab cannot reset a sort mode chosen in another. Rename-only requests from Task 18 keep working unchanged.

**Dependencies:** Tasks 17, 18

**Files likely touched:**
- `…/kanban/board/CardViewOrder.java`
- `…/kanban/board/BoardService.java`, `…/kanban/board/BoardDtos.java`
- `backend/src/test/java/com/example/kanban/board/CardViewOrderTest.java`, `SortModeApiTest.java`

**Estimated scope:** M (5 files)

## Task 20: Sorted-mode movement rules

**Description:** While a board is in `date` or `priority` mode, same-column reorders are refused and cross-column moves land at the bottom.

**Acceptance criteria:**
- [x] A same-column move in a sorted mode returns 409 `REORDER_NOT_ALLOWED_WHILE_SORTED` and changes nothing (SORT-5).
- [x] A cross-column move in a sorted mode succeeds if the target has room, lands at position = target count, and ignores any `targetIndex`; a full target still returns `WIP_LIMIT_EXCEEDED`.
- [x] After switching back to `custom`, the moved card is at the bottom of the target column and the other cards keep their relative order (SORT-6); invariant helper passes.

**Verification:**
- [x] Tests pass: BE (`SortedMoveApiTest`, 9 tests; full suite 187 tests, 0 failures, 0 skipped; `./mvnw verify` green including all 13 `stress` tests)
- [x] Build succeeds: BE (includes `ArchitectureTest`)
- [x] Manual check: `curl` a move in `priority` mode with a stale `targetIndex` (temp file DB: stale `targetIndex: 99` returned 200 and landed at position 1; switching to `custom` showed `X` at 0 and `Mover` at 1)

**Dependencies:** Tasks 12, 13, 19

**Files likely touched:**
- `…/kanban/placement/PlacementService.java`
- `backend/src/test/java/com/example/kanban/card/SortedMoveApiTest.java`

**Estimated scope:** S (2 files)

## Task 21: Persistence across restart

**Description:** Prove data survives a restart using a real file-mode H2 database.

**Acceptance criteria:**
- [x] A test writes boards, columns with non-default limits, cards with positions and a non-default `sortMode` into a temp-dir file database, closes the Spring context, starts a new one on the same file and finds everything identical (PERSIST-1).
- [x] Manual restart check passes: create data, stop the app, start it, data is present.

**Verification:**
- [x] Tests pass: BE (`PersistenceTest`; full suite 175 tests, 0 failures, 0 skipped; `./mvnw verify` green including all 13 `stress` tests)
- [x] Build succeeds: BE (includes `ArchitectureTest`)
- [x] Manual check: started the jar twice on the same temp file DB, created a board with a non-default limit (5), two cards with positions 0/1 and `sortMode: priority`; the board JSON after the restart was identical. Proof the test can fail: reopening the second context on an in-memory DB failed with `Board 1 not found`.

**Dependencies:** Task 20

**Files likely touched:**
- `backend/src/test/java/com/example/kanban/PersistenceTest.java`
- A small test config if the file path needs overriding

**Estimated scope:** S (1-2 files)

## Checkpoint D: API complete (Tasks 15-21)
- [x] `./mvnw verify` is green including every `stress` test; zero skipped tests (188 tests, 0 failures, 0 errors, 0 skipped; 13 `stress` tests, 2026-12-06)
- [x] Every WIP, SORT, CRUD and PERSIST criterion has a named passing test (WIP-6's stale-tab half is deferred to Task 32 by the plan's Spec Coverage)
- [x] `curl` smoke test of all 12 endpoints against the running app (all returned the expected 2xx; `GET` after delete returned 404, 2026-12-06)
- [x] The API contract is now frozen for the UI; changing it needs approval (review found the implementation matches `SPEC.md`; freeze takes effect at Pedro's sign-off)
- [x] Floor review of the whole diff (no suppressions, stubs, skipped tests, coverage exclusions or secrets; `gitleaks` clean)
- [x] Run osv-scanner (osv-scanner scan source -r .) and report findings. (`No issues found`, 2026-12-06)
- [x] Review with Pedro before proceeding (approved 2026-12-06)

---

# Phase 5: UI

## Task 22a: Design contract, tokens and tooling

**Description:** Fix the front end's visual contract and install the tooling every later UI task builds on: Impeccable context files, shadcn/ui initialised against Tailwind v4, the dual light/dark token sets, the Geist typeface, the theme control, and Playwright so the visual loop works from here on. Build to the direction contract in `.impeccable/surfaces/frontend-src-components-boardview-tsx.md`; read it before choosing any value. No product UI is built in this task.

**Acceptance criteria:**
- [x] `PRODUCT.md` records product truth `SPEC.md` does not hold (audiences, positioning, principles, the craft bar) and points at `SPEC.md` for rules instead of restating them. `DESIGN.md` records palette, type, spacing, radius, motion and component rules for both themes, scoped to an `Operate` surface.
- [x] shadcn/ui initialised for Vite + Tailwind v4: `components.json`, the `@/*` alias in `tsconfig.json` and `vite.config.ts`, `src/lib/utils.ts`, and `src/index.css` rewritten with `:root`/`.dark` variables, `@theme inline` and the `tw-animate-css` import.
- [x] Palette, radius, spacing and motion durations exist as named tokens, defined twice — a `:root` set and a `.dark` set. No component added by later tasks uses raw hex or a bare `slate-*` class, and every colour is legible in both themes.
- [x] A theme control offers System, Light and Dark, defaults to System, and persists the choice. The resolved theme is applied before first paint by a small inline script, so there is no flash of the wrong theme.
- [x] Semantic colours (full, overdue, error) have per-theme values rather than inversions, and contrast is checked in both themes.
- [x] One variable typeface (two only if they have clearly distinct roles) recorded in `DESIGN.md`, self-hosted (a committed `woff2` or a pinned `@fontsource-variable/*` package) with `font-display: swap`, `latin` subset, a preload and a fallback stack. Counts and due dates use `tabular-nums`.
- [x] Motion rules recorded: animation only answers a user action, `prefers-reduced-motion` is honoured, and no reflow animation is placed on a draggable card.
- [x] Playwright installed and configured, with a smoke spec that loads the app and asserts zero third-party network requests on first paint (this is also the font-hosting check).
- [x] `impeccable shot` at 320, 768, 1024 and 1440 renders the existing board list with the token layer applied.

**Verification:**
- [x] Tests pass: FE (`npm run typecheck`, `npm run lint`, `npm test`, `npm run build`): 33 tests, 0 failures; coverage 94.18% lines (81/86), above the 90.2% ratchet
- [x] E2E passes: `npm run test:e2e` (smoke spec, back end up): 1 passed, zero third-party requests, Geist loaded locally
- [x] Build succeeds: FE (`vite build`)
- [x] Manual check: devtools network shows no third-party requests (asserted in the smoke spec); `DESIGN.md` names every token the existing UI uses. Screenshots at 320/768/1024/1440, dark and menu states are in `.impeccable/review/22a/`

**Dependencies:** Tasks 3, 7

**Prerequisite:** Impeccable installed with `npx impeccable install` from the repo root and the agent reloaded, so `init`, `document` and `shot` are available. Feed it `SPEC.md` rather than re-deriving product answers.

**Files likely touched:**
- `PRODUCT.md`, `DESIGN.md`
- `frontend/components.json`, `frontend/tsconfig.json`, `frontend/vite.config.ts`
- `frontend/src/lib/utils.ts`, `frontend/src/index.css`
- `frontend/src/lib/theme.ts`, `frontend/src/lib/theme.test.ts`
- `frontend/src/components/ThemeToggle.tsx`, `frontend/src/components/ThemeToggle.test.tsx`
- `frontend/src/components/ui/dropdown-menu.tsx`
- `frontend/index.html` (inline theme script)
- `frontend/src/assets/fonts/*` or `frontend/package.json` (font package)
- `frontend/playwright.config.ts`, `frontend/e2e/smoke.spec.ts`
- `frontend/package.json`, `frontend/package-lock.json`

**Estimated scope:** L (≈10 files, above the usual L — see the note at the top of this file)

## Task 22b: Board view: columns, fill, full marker

**Description:** Selecting a board opens its view: columns in server order, each header showing `count/limit` and a text-and-icon marker when full, built from the tokens and `ui/` primitives fixed in 22a.

**Acceptance criteria:**
- [x] Each column header shows `n/limit` from the server payload (UI-1).
- [x] At `count == limit` the column shows a "Full" text marker plus an icon, not color alone (UI-2).
- [x] The full marker's icon has an accessible name, so the marker survives a screen reader without the surrounding text.
- [x] Columns and cards render in exactly the order the server returns; the client never sorts; loading and error states show the `ApiError` message.

**Verification:**
- [x] Tests pass: FE (`BoardView.test.tsx`: `3/4`, full marker text, accessible icon name, order as given, meter fill, 4xx not retried; `npm test` 48 tests, 0 failures; coverage 95.41% lines (104/109), up from the 94.2% ratchet)
- [x] Build succeeds: FE (`npm run typecheck`, `npm run lint`, `npm run build`)
- [x] Manual check: create cards with `curl` up to the limit and see the marker (temp file DB: `In Progress` showed `3/3` and `Full`, and a fourth create returned 409)
- [x] Manual check: screenshots at 320, 768, 1024 and 1440 with a full column on screen (Playwright captures in `.impeccable/review/22b/`, light and dark; the installed Impeccable CLI 4.13.2 has no `shot` subcommand, so the equivalent capture used Playwright)

**Dependencies:** Task 22a

**Files likely touched:**
- `frontend/src/api/boards.ts` (`useBoard`)
- `frontend/src/components/BoardView.tsx`, `frontend/src/components/Column.tsx`
- `frontend/src/components/BoardView.test.tsx`
- `frontend/src/App.tsx`

**Estimated scope:** M (5 files)

## Task 23: Card display: priority badge and overdue highlight

**Description:** Render each card with a priority badge and an overdue due-date marker. The overdue check is a pure helper with the date injected.

**Acceptance criteria:**
- [x] `isOverdue(dueDate, today)`: true when the due date is before today's local date, false on the due day, false when later or absent; tested around midnight with an injected date (local date, not UTC). (`overdue.test.ts`, 8 tests, including a local-midnight case and month/year boundaries.)
- [x] Each priority renders a colored badge that also carries a text label (UI-4). (`Card.test.tsx`: all four words render and each rendered dot carries its own token colour; `priority.test.ts`: the four tokens are distinct.)
- [x] An overdue due date is highlighted with text or an icon in addition to color (UI-5). (`Overdue · yyyy-MM-dd` in amber with an alert icon; a due date on the day is not marked.)

**Verification:**
- [x] Tests pass: FE (`overdue.test.ts` 9 tests, `Card.test.tsx` 10 tests; full suite 69 tests, 0 failures; coverage 96.3% lines (130/135), up from the 95.4% ratchet)
- [x] Build succeeds: FE (`npm run typecheck`, `npm run lint`, `npm run build`)
- [x] Manual check: cards with yesterday, today and tomorrow due dates (real back end with a temp file DB, Playwright at 1280px: yesterday showed `Overdue · 2026-12-07`, today and tomorrow showed their dates with no marker, the no-date card showed none, and all four priority words rendered)

**Dependencies:** Task 22b

**Files likely touched:**
- `frontend/src/lib/overdue.ts`, `frontend/src/lib/overdue.test.ts`
- `frontend/src/components/PriorityBadge.tsx`
- `frontend/src/components/Card.tsx`, `frontend/src/components/Card.test.tsx`

**Estimated scope:** M (5 files)

## Task 24: Dialog and toast infrastructure, card create and edit

**Description:** Add the shadcn/ui primitives this flow needs (dialog, input, textarea, select, sonner) to `ui/`, then build the card create and edit forms on top of them. Radix supplies focus trapping, Esc handling and ARIA; the task proves it rather than reimplementing it.

**Acceptance criteria:**
- [x] Create and edit dialogs work against the API (title 1-120, description up to 2000, due date, priority defaulting to `medium`); the client mirrors the limits but shows the server's 400 message when it disagrees.
- [x] Creating into a full column shows a toast with the server's `message` (it names the column and limit) and no card appears (UI-3, create path).
- [x] The dialog traps focus and closes on Esc; the toast is announced to assistive tech.

**Verification:**
- [x] Tests pass: FE (`CardFormDialog.test.tsx`: success, 400, 409, priority selection, edit prefill, focus trap and Esc; full suite 79 tests, 0 failures; coverage 96.01% lines (193/201), within the 96.3% ratchet tolerance)
- [x] Build succeeds: FE (`npm run typecheck`, `npm run lint`, `npm run build`)
- [x] Manual check: create a fourth card in `In Progress` and read the toast (Playwright against a real back end: three cards created, the fourth returned 409 and the toast showed `Column 'In Progress' is full (3/3).`, the card did not appear and the header stayed `3/3`)
- [x] Screenshots: the create dialog, edit dialog, validation error and full-column toast at 320, 768, 1024 and 1440, light and dark, saved in `.impeccable/review/24/` with a short README naming each file

**Dependencies:** Tasks 17, 23

**Files likely touched:**
- `frontend/src/components/ui/dialog.tsx`, `input.tsx`, `textarea.tsx`, `select.tsx`, `sonner.tsx`
- `frontend/src/features/card/CardFormDialog.tsx`, `frontend/src/features/card/CardFormDialog.test.tsx`
- `frontend/src/api/cards.ts`

**Estimated scope:** M (5 files)

## Task 25: Confirm dialog and card delete

**Description:** A reusable confirmation dialog composed from `ui/alert-dialog.tsx`, first used for deleting a card.

**Acceptance criteria:**
- [x] Deleting a card asks for confirmation (UI-8; confirmed by Pedro); cancelling changes nothing. (`Card.test.tsx`: the `Delete card?` alertdialog names the card and the consequence, and cancelling sends no request; `ConfirmDialog.test.tsx`: Cancel and Escape close without calling the action, and while pending both actions are disabled and Escape is ignored.)
- [x] After confirming, the card is gone and the column fill updates from the refetched board. (`BoardView.test.tsx`: confirm sends `DELETE /api/cards/1`, refetches `/api/boards/1`, the card disappears and the header moves from `3/4` to `2/4`. The dialog stays open with its actions disabled until the request settles; a 404 from a stale tab shows the server message and re-syncs, and a network failure shows the fallback message and re-syncs.)

**Verification:**
- [x] Tests pass: FE (`ConfirmDialog.test.tsx` 5 tests, `Card.test.tsx` 14, `BoardView.test.tsx` 14; full suite 90 tests, 0 failures; coverage 96.06% lines (220/229), within the 96.3% ratchet tolerance; BE 175 tests, 0 failures, unchanged)
- [x] Build succeeds: FE (`npm run typecheck`, `npm run lint`, `npm run build`)
- [x] Manual check: delete from a full column, then add a card there (Playwright against a real back end on a throwaway file DB: `In Progress` `3/3` → delete → `2/3` → new card through the dialog → `3/3` and `Full`)
- [x] Screenshots: the confirmation dialog, the cancelled state and the column after deletion at 320, 768, 1024 and 1440, light and dark, saved in `.impeccable/review/25/` with a short README naming each file (24 captures plus the refilled-slot check)

**Dependencies:** Task 24

**Files likely touched:**
- `frontend/src/components/ui/alert-dialog.tsx`
- `frontend/src/components/ConfirmDialog.tsx`, `frontend/src/components/ConfirmDialog.test.tsx`
- `frontend/src/components/Card.tsx`
- `frontend/src/api/cards.ts`

**Estimated scope:** S (4 files)

## Task 26: Column create, edit and delete

**Description:** Column management in the board view using the `ui/` dialog and input primitives, including the limit field and a delete confirmation that states how many cards go with it.

**Acceptance criteria:**
- [x] Create and edit forms take a name (1-40) and a required integer limit (1-99); there is no "unlimited" option.
- [x] Lowering a limit below the count shows the server's `LIMIT_BELOW_CARD_COUNT` message and the old limit stays.
- [x] Deleting a column asks for confirmation stating the number of cards that will be deleted (UI-8).

**Verification:**
- [x] Tests pass: FE (`ColumnFormDialog.test.tsx` 5 tests: create, edit, limit-below-count with board re-sync, non-integer limit, required fields; `Column.test.tsx` 6 tests: 3-card and 1-card confirmation text, cancel, delete, edit prefill, stale-tab 404; `BoardView.test.tsx`: new-column action plus the board re-sync after column create, edit and delete, each proven able to fail by removing the invalidation; full suite 105 tests, 0 failures; coverage 96.73% lines (267/276), up from the 96.3% ratchet)
- [x] Build succeeds: FE (`npm run typecheck`, `npm run lint`, `npm run build`; BE `./mvnw test` 175 tests, 0 failures, unchanged)
- [x] Manual check: lower a limit below its count; delete a column with cards (Playwright against a real back end on a throwaway file DB: limit `2` on `3/3` returned the 409 message with the dialog open and the column still `3/3`; deleting `In Progress` removed it and its 3 cards and left `To Do` and `Done` unchanged)
- [x] Screenshots: the column create dialog, the limit-below-count error, the delete confirmation with its card count and the board after deletion at 320, 768, 1024 and 1440, light and dark, saved in `.impeccable/review/26/` with a short README naming each file (32 captures)

**Dependencies:** Tasks 15, 16, 25

**Files likely touched:**
- `frontend/src/api/columns.ts`
- `frontend/src/features/column/ColumnFormDialog.tsx`, `frontend/src/features/column/ColumnFormDialog.test.tsx`
- `frontend/src/components/Column.tsx`

**Estimated scope:** M (4 files)

## Task 27: Board rename and delete

**Description:** Rename and delete from the board view header; the delete confirmation states how many cards will be deleted, taken from the loaded board.

**Acceptance criteria:**
- [x] Rename works with the 1-60 limit and shows the server's 400 message when rejected. (`BoardHeader.test.tsx`: the dialog is prefilled, trims the name, sends `PATCH /api/boards/1` and closes; an empty name shows the server's `name must be between 1 and 60 characters` with the dialog open. `BoardView.test.tsx`: the heading updates from the refetched board.)
- [x] Delete asks for confirmation stating the total card count (UI-8); on confirm the app returns to the board list and the board is gone. (`BoardHeader.test.tsx`: the `Delete board?` alertdialog states the board name and `5 cards`, Cancel sends nothing, confirm sends `DELETE /api/boards/1` and calls `onBack`; a 404 shows the server message and stays. `App.test.tsx`: after confirming, the list is refetched and reads `No boards yet.`)

**Verification:**
- [x] Tests pass: FE (`BoardHeader.test.tsx` 9 tests, `BoardView.test.tsx` 20, `App.test.tsx` 4, `lib/cards.test.ts` 3; full suite 120 tests, 0 failures; coverage 97.14% lines (306/315), up from the 96.7% ratchet; BE 175 tests, 0 failures, unchanged)
- [x] Build succeeds: FE (`npm run typecheck`, `npm run lint`, `npm run build`)
- [x] Manual check: delete a board that has cards, reload the list (Playwright against a real back end on a throwaway file DB: `Product Roadmap` with 6 cards; the confirmation stated `6 cards`, confirming returned to the list and a reload still showed `No boards yet.`)
- [x] Screenshots: the rename form, its 400 message, the delete confirmation with the total card count and the board list after deletion at 320, 768, 1024 and 1440, light and dark, saved in `.impeccable/review/27/` with a short README naming each file (32 captures)

**Review follow-up (code review of `13db643`):**
- `cardCountLabel` moved to `frontend/src/lib/cards.ts`, shared with `Column`; the copy in the new component had untested `0`/`1` branches, so it now has its own three-case unit test.
- Deleting a board drops its cached detail (`removeQueries`), so a stale list entry cannot flash the deleted board before the server's 404.
- The rename dialog refuses dismissal (Escape, outside click, close button) and disables Cancel while the request is in flight, matching `ConfirmDialog`'s pending behavior.

**Dependencies:** Tasks 18, 25

**Files likely touched:**
- `frontend/src/api/boards.ts`
- `frontend/src/components/BoardHeader.tsx`, `frontend/src/components/BoardHeader.test.tsx`
- `frontend/src/components/BoardView.tsx`
- `frontend/src/lib/cards.ts`, `frontend/src/lib/cards.test.ts` (review follow-up)

**Estimated scope:** M (4 files)

## Task 28: Drag and drop (mouse and keyboard)

**Description:** `@dnd-kit` drag and drop in custom mode with pointer and keyboard sensors. The drop target (column and index) is computed by a pure function; the client always sends the move and shows the board the server returns. Adds `@dnd-kit` (approved in the spec).

**Acceptance criteria:**
- [x] Dragging across columns and within a column sends `targetColumnId` and `targetIndex`; the board shown afterwards is the server's returned board. (`dropTarget.test.ts` covers cross-column, same-column, empty-column and geometry cases; `useBoardDrag.test.tsx` sends the plan; `useMoveCard.test.tsx` proves the cached board becomes the server's response.)
- [x] The keyboard sensor can pick up, move and drop a card (UI-7); drag announcements are configured. (Pointer and Keyboard sensors in `BoardView`; `dragAnnouncements.ts` names the card and target column, with its own test; Playwright lifted with Space and dropped into another column with Space/ArrowRight/Space.)
- [x] The client never refuses a drop because a column looks full: a component test shows the request is sent for a full column. (`handleDrop` test: a full `Done` column still produces the move plan; `Column` renders a droppable even when full.)

**Verification:**
- [x] Tests pass: FE (`dropTarget.test.ts` 16 tests, `dragAnnouncements.test.ts` 7, `useBoardDrag.test.tsx` 4, `useMoveCard.test.tsx` 1, `CardDragPreview.test.tsx` 1; full suite 152 tests, 0 failures; coverage 97.54% lines (398/408), up from the 97.1% ratchet; BE `./mvnw test` 175 tests, 0 failures, unchanged)
- [x] Build succeeds: FE (`npm run typecheck`, `npm run lint`, `npm run build`; the bundle-size warning is a warning, not a failure)
- [x] Manual check: drag by mouse and by keyboard in the browser (Playwright against a real back end on a throwaway file DB: mouse moved `Mouse drag me` from `To Do` to `In Progress`; keyboard moved `Keyboard drag me` with Space, ArrowRight, Space and the live region announced `Card Keyboard drag me is over In Progress.`; `GET /api/boards/1` matched both times)
- [x] Screenshots: a card lifted by the keyboard sensor with its drag announcement, a pointer drag over a target column and the board after the drop at 320, 768, 1024 and 1440, light and dark, saved in `.impeccable/review/28/` with a short README naming each file (24 captures; the announcement text is recorded in the README)

**Review follow-up (code review of `ef5cfcf`):**
- Pointer drags now use `pointerWithin`, so a release outside every column cancels instead of snapping to the nearest lane; keyboard drags keep `closestCorners` because they carry no pointer. A card under the pointer still wins over its containing column (`frontend/src/lib/boardCollision.ts`, four tests).
- Drag announcements now name the hovered position (`In Progress, position 2 of 3`) or `at the end` for a column target, so a screen-reader user can tell where the card will land, not only which column.
- Front-end coverage 97.62% lines (411/421), up from 97.5% (398/408).

**Dependencies:** Tasks 12, 13, 22b, 23

**Files likely touched:**
- `frontend/package.json`, `frontend/package-lock.json`
- `frontend/src/lib/dropTarget.ts`, `frontend/src/lib/dropTarget.test.ts`
- `frontend/src/features/card/useMoveCard.ts`
- `frontend/src/components/BoardView.tsx`, `Column.tsx`, `Card.tsx`
- `frontend/src/lib/boardCollision.ts`, `frontend/src/lib/boardCollision.test.ts` (review follow-up)
- `frontend/src/lib/dragAnnouncements.ts`, `frontend/src/lib/dragAnnouncements.test.ts` (review follow-up)

**Estimated scope:** M (6-8 files, mostly small edits)

## Task 29: Rejected drop: message, rollback, re-sync

**Description:** Handle a refused move: show the server's message, put the card back where it started, and re-sync the board from the server.

**Acceptance criteria:**
- [x] On 409 `WIP_LIMIT_EXCEEDED`, a toast shows the server's message naming the column and its limit, and the card is displayed at its original column and position (UI-3). (`useMoveCard.test.tsx`: the toast reads `Column 'Done' is full (2/2).`, and the re-synced board still holds the card in its source column at position 0.)
- [x] Every failed move (409, 404, 400 or network error) ends with a board refetch; no optimistic state is left behind. (`useMoveCard.test.tsx`: each error case ends with `GET /api/boards/1` and the cache equal to the refetched board; the board is only ever replaced by a server response, so there is nothing optimistic to undo.)
- [x] `REORDER_NOT_ALLOWED_WHILE_SORTED` and `NOT_FOUND` from a stale tab show their message and re-sync. (`useMoveCard.test.tsx`: both show the server's message and refetch; the stale-tab case re-syncs to a board where the card is already gone.)

**Verification:**
- [x] Tests pass: FE (`useMoveCard.test.tsx` 6 tests: the original success case plus the five failure paths; proven able to fail by replacing the error handler with a no-op and watching all five fail. Full suite 163 tests, 0 failures; coverage 97.64% lines (415/425), up from the 97.62% ratchet)
- [x] Build succeeds: FE (`npm run typecheck`, `npm run lint`, `npm run build`; the bundle-size warning is a warning, not a failure)
- [x] Manual check: drop into a full column and watch the card return (Playwright against a real back end on a throwaway file DB: eight drops at 320/768/1024/1440, light and dark; every one logged `POST /api/cards/9/move 409` then `GET /api/boards/2 200`, the toast showed `Column 'In Progress' is full (3/3).`, the card was back in `To Do`, and the server still held `In Progress` at 3/3)
- [x] Screenshots: the rejected-drop toast with the card back in its original column, and the re-synced board, at 320, 768, 1024 and 1440, light and dark, saved in `.impeccable/review/29/` with a short README naming each file (16 captures; the 320 captures use the keyboard path because the target column is off-screen at that width)

**Review follow-up (code review of `6007ed3`):**
- `apiErrorMessage(error, fallback)` in `frontend/src/api/client.ts` replaces the `error instanceof ApiError ? error.message : fallback` expression at all eight call sites, so the next refusal message has one place to change.
- `resyncBoard(queryClient, boardId)` in `frontend/src/api/boards.ts` owns the `refetchType: 'all'` re-sync. Card, column and board delete failures and both form refusals now share it, so a mutation that fails after navigating away cannot leave a stale cache; only the move path had the option before.
- `useMoveCard.test.tsx` asserts the toast is `data-type="error"` (turning it into a success toast now fails all five refusal cases) and the success case returns a `movedBoard` fixture where the card actually lands in `Done`.

**Dependencies:** Tasks 24, 28

**Files likely touched:**
- `frontend/src/features/card/useMoveCard.ts`, `frontend/src/features/card/useMoveCard.test.tsx`
- `frontend/src/components/BoardView.tsx`

**Estimated scope:** S (3 files)

## Task 30: Sort selector and sorted-mode behavior

**Description:** A sort control per board built as a segmented `ui/toggle-group.tsx`: three fixed modes are more discoverable as a control than a dropdown, and Radix Select needs pointer-event shims in jsdom for no UX gain. In `date` and `priority` modes the UI blocks within-column reordering and still allows cross-column drops.

**Acceptance criteria:**
- [x] The selector offers `custom`, `date` and `priority`, saves the choice through the API, and the UI displays the server's order without sorting on the client (UI-6). (`SortSelector.test.tsx`: the stored mode is selected, a click sends `PATCH /api/boards/1` with `{ "sortMode": "date" }` and the cache takes the server's board; clicking the selected mode sends nothing; a second mode clicked while the first save is in flight sends no second request; a refusal shows the server message and re-syncs; the cached board summary updates without a refetch. `BoardView.test.tsx`: switching to `priority` renders the returned priority order (`Ship feature`, `Write tests`, `Review diff`), which differs from the stored array order and from the position/date order, so a client-side position sort fails the test.)
- [x] In sorted modes a within-column drop sends nothing; a cross-column drop is still sent (UI-6). (`dropTarget.test.ts`: a within-column card drop and a drop on the own column container return nothing in `date`/`priority`; a cross-column drop still plans. `useBoardDrag.test.tsx`: the hook passes the board's mode through and sends only the cross-column move. `dragAnnouncements.test.ts`: a within-column hover and drop in `date`/`priority` announce that reordering is unavailable instead of claiming a move; cross-column announcements stay normal.)
- [x] The selector reflects the stored `sortMode` after a reload. (`SortSelector.test.tsx`: a board loaded with `priority` shows `Priority` checked; the Playwright pass reloaded the app in every viewport/theme and read the mode back from the server.)

**Verification:**
- [x] Tests pass: FE (`SortSelector.test.tsx` 6 tests; `dragAnnouncements.test.ts` +6; `dropTarget.test.ts` +4; `useBoardDrag.test.tsx` +1; `BoardHeader.test.tsx` +1; `BoardView.test.tsx` +1; full suite 182 tests, 0 failures; coverage 97.84% lines (453/463), up from the 97.64% ratchet). BE `./mvnw test` 175 tests, 0 failures, unchanged.
- [x] Build succeeds: FE (`npm run typecheck`, `npm run lint`, `npm run build`; the bundle-size warning is a warning, not a failure)
- [x] Manual check: switch modes with mixed priorities and due dates (Playwright against a throwaway back end on 8081 with a file DB under `/tmp/opencode/task30/` and Vite on 5174: in `To Do`, `custom` showed Refine copy / Fix bug / Ship release / Write docs, `date` showed Fix bug / Refine copy / Write docs / Ship release, `priority` showed Fix bug / Ship release / Refine copy / Write docs; the server order matched the DOM order in all 24 viewport/theme passes and the stored `sortMode` matched the selected mode)
- [x] Screenshots: the sort selector and the board in `custom`, `date` and `priority` order at 320, 768, 1024 and 1440, light and dark, saved in `.impeccable/review/30/` with a short README naming each file (24 captures; the README records the server/DOM order evidence)

**Dependencies:** Tasks 19, 20, 28

**Files likely touched:**
- `frontend/src/components/ui/toggle-group.tsx`
- `frontend/src/components/SortSelector.tsx`, `frontend/src/components/SortSelector.test.tsx`
- `frontend/src/components/BoardHeader.tsx`
- `frontend/src/lib/dropTarget.ts`

**Estimated scope:** M (4 files)

## Task 30a: Drag feedback from the Impeccable critique

**Description:** Fix the critique's drag findings F1–F9, F11 and F12; F10 is declined because an amber "near full" cue on hover is a warning mode, which `SPEC.md` and `AGENTS.md` forbid. The work is front-end only: no API, rule or error-code change.

**Acceptance criteria:**
- [x] A drop in the gap between two cards inserts between them, not at the bottom. The collision detector ignores the lifted card (whose rect follows the pointer) and resolves the pointer to the nearest card in the target column; the same-column planner inserts before/after and removes the source slot (F1).
- [x] A cross-column drag shows the insertion point at the index the request will send: a 2px line above the card at that index, below the last card for the bottom, and a dashed slot for an empty column (F2).
- [x] The resolved target column is marked with a visible token (`border-primary/50 ring-2 ring-primary/30`) in both themes, independent of the column's own `isOver` (F3).
- [x] A sorted-mode within-column drop shows a toast naming the mode and pointing at Custom; no request is sent and the screen-reader announcement still explains the block (F4).
- [x] The drop announcement is neutral ("Dropped; waiting for the server."); the server-confirmed outcome ("Moved to …" / "Move refused: …") comes from `useMoveCard` in an assertive region. Drag hover uses a polite region; dnd-kit's assertive region is silenced (F5).
- [x] The lifted card is sized from the source card's measured rect, with a viewport max-width (F6, F11).
- [x] While a move is in flight the board is `aria-busy` and every drag handle is disabled (F7).
- [x] The whole column is the droppable, so dropping on the header inserts at the top instead of cancelling (F8).
- [x] The drag handle is 44px and separated from Edit/Delete in the title row; the whole card body is not a drag activator (F9).
- [x] Focusing the handle shows the keyboard hint "Space to lift · arrows to move · Esc to cancel" (F12).

**Verification:**
- [x] Tests pass: FE (`npm run typecheck`, `npm run lint`, `npm test` 214 tests, 0 failures; coverage 98.03% lines (548/559), up from the 97.84% ratchet; `npm run build`)
- [x] Live Playwright pass against the real back end and Vite, 1440×900: gap drop sent `targetIndex: 2` and landed between the two cards; header drop sent `targetIndex: 0`; a full column still received the request and returned the 409 toast plus the assertive "Move refused" outcome; a sorted within-column drag showed the toast and sent nothing; a sorted cross-column drag previewed and landed at the bottom; the overlay matched the 288.5px source card; the keyboard hint appeared on focus. A second pass proved a same-column gap drop (`targetIndex: 2`) and a keyboard-only move (`Space`, `ArrowRight`, `Space` → `In Progress`). The test boards were deleted afterwards.
- [x] Build succeeds: FE (the 500kB chunk-size warning is a warning, not a failure)
- [x] Screenshots: `.impeccable/review/30a/` (insertion line, full-column refusal, sorted-mode toast, keyboard hint, 1440 light and 390 light), with a README naming each file
- [x] Floor review: no suppressions, stubs, skipped tests, coverage exclusions or tracked secrets; `CONSTRAINTS.md` coverage row updated to the improved number. gitleaks' two findings are the untracked, gitignored Impeccable seed JSON, not source.

**Dependencies:** Tasks 28, 29, 30

**Files likely touched:**
- `frontend/src/lib/{dropTarget,boardCollision,dragAnnouncements}.ts`
- `frontend/src/features/card/{useBoardDrag,useMoveCard,CardDragPreview}.tsx`
- `frontend/src/components/{BoardView,Column,Card}.tsx`
- Their tests

**Estimated scope:** M (9 files plus tests)

## Task 30b: Board view audit findings

**Description:** Triage and fix the Impeccable audit of the board view (2026-12-11, 15/20, 2 P1, 4 P2, 3 P3; report at `.impeccable/audit/2026-12-11T17-45-48Z__frontend-src-components-boardview-tsx.md`). Front-end only: no API, rule or error-code change.

**Acceptance criteria:**
- [x] The insertion line follows the pointer: the preview updates on `onDragMove` as well as `onDragOver`, so sliding inside the hovered card no longer leaves the line on the old slot while the drop uses the new one (P1). Regression test in `useBoardDrag.test.tsx`; in the browser the line moved from above to below the card and the request agreed with it, and it disagreed with the wiring removed.
- [x] Destructive text clears 4.5:1 in both themes: light `--destructive` is `#b91c1c` and the confirm action is a solid Error Red button using `--destructive-foreground` (P1). Measured from computed styles: confirm 6.47:1 light / 6.95:1 dark, quiet delete hover 5.45:1 / 6.38:1.
- [x] The "New column" tile is visible in light and quiet in dark: lane-width, 32px, Quiet Muted fill, dashed Hairline, Muted Ink, Soft Signal hover (P2).
- [x] Card actions are named with their card: `Edit <title>` and `Delete <title>` (P2).
- [x] A lane leaves a 16px sliver of the next lane at 320, 360 and 390 with no page overflow (P2).
- [x] Error toasts take the error surface: Error Red text and icon on a 10%/20% tint, 5.22:1 in both themes, verified with a real 409; every other toast stays neutral (P3).
- [x] The new-card dialog names its target column, and the board-name field uses the `Input` component (P3).
- [x] Declined, with the reason recorded: the dialog dim layer (P2) and the 536 kB chunk (P3) stay out of scope for V1; the WIP message keeps its straight quotes because `SPEC.md` documents that exact message as the contract example, so changing it is an "Ask first" contract change.

**Verification:**
- [x] FE passes: `npm run typecheck`, `npm run lint`, `npm test` 234 tests, 0 failures, coverage 98.40% lines (616/626); `npm run build` (the 500kB chunk warning is the declined P3).
- [x] Live Playwright passes against the real back end and Vite: the drag line and the drop request agreed after the fix and disagreed with the wiring removed; contrast measured in both themes; a real WIP refusal rendered the error toast; the peek measured 16px at 320/360/390.
- [x] Screenshots: `.impeccable/review/checkpoint-e/` (`list/` from `impeccable shot` at 320/768/1024/1440, `board/` at the same widths plus 1440 dark), with a README naming each file.
- [x] Floor review: no suppressions, stubs, skipped tests, coverage exclusions or tracked secrets; the `CONSTRAINTS.md` coverage row is updated to the improved number.

**Dependencies:** Tasks 22a-30

**Files likely touched:**
- `frontend/src/components/{BoardView,Card,Column,BoardList}.tsx`
- `frontend/src/features/card/{useBoardDrag,CardForm,CardFormDialog}.*`
- `frontend/src/components/ui/button.tsx`, `frontend/src/index.css`, `DESIGN.md`

**Estimated scope:** M (10 files plus tests)

## Task 30c: Board view critique P1s

**Description:** Fix the P1s of the 2026-12-11 board view critique (23/40) that survived review: a refused create destroyed the typed card (F2), and a sorted view opened a reorder slot and then refused the drop (F1). The critique's other two suggestions — a persistent `Sorted view · switch to Custom to reorder` note and the F3 limit statement — were withdrawn by Pedro on 2026-12-11, so the board view states neither. Front-end only: no API, rule or error-code change.

**Acceptance criteria:**
- [x] A create refused with `WIP_LIMIT_EXCEEDED` keeps the dialog open with the typed title, description, due date and priority, shows the server's message inline in a `role="alert"`, and re-syncs the board behind it (F2). This supersedes Task 24's create-path toast: the message now sits where the work is, and the toast is gone.
- [x] In `date` and `priority` mode a within-column drag opens no slot: the sortable context returns no displacement, so the interface no longer promises a reorder the server refuses. Cross-column drops and the keyboard sensor still work, and the drop-time refusal stays as the fallback (F1).
- [x] Withdrawn at Pedro's request: the sorted-view note and the F3 limit statement. The header carries no note, the board carries no caption, and the lane readout stays `N of M cards`. The rule being unnamed on screen is an accepted gap, not a defect to fix.

**Verification:**
- [x] Tests pass: FE (`npm run typecheck`, `npm run lint`, `npm test` 238 tests, 0 failures; coverage 98.56% lines (618/627), above the 98.40% ratchet; `npm run build`). BE `./mvnw test` 175 tests, 0 failures, unchanged.
- [x] Live Playwright pass against the real back end and Vite, 1280×900: 14 checks. One identical drag (middle card lifted 120px over the card above) opens a slot and sends the move in custom order, and opens no slot, sends nothing and shows the refusal toast in date order. With the old strategy restored the sorted drag opened a slot, so the check is proven able to fail. A create into a column filled from outside the dialog kept the dialog, the title and the description, showed `Column 'Full check' is full (1/1).` inline, and the lane re-synced to `1/1`. No caption and no sorted-view note render in either mode.
- [x] Screenshots: `.impeccable/review/p1s/` (custom order, sorted order, the refused create with the card intact, the re-synced lane), with a README naming each file.
- [x] Floor review: no suppressions, stubs, skipped tests, coverage exclusions or tracked secrets.

**Dependencies:** Tasks 24, 28, 30

**Files likely touched:**
- `frontend/src/features/card/CardForm.tsx`, `frontend/src/components/Column.tsx`, `BoardView.tsx`
- `frontend/src/lib/sortStrategy.ts` (new) and its test
- Their tests

**Estimated scope:** S (6 files plus tests)

## Task 30d: Readable due dates (F13)

**Description:** Write a due date as `Dec 11` instead of the raw `2026-12-11`, in both the plain and the overdue rendering, while keeping the exact value on the `<time>` element. Front-end only: no API, rule or error-code change.

**Acceptance criteria:**
- [x] A due date reads `Dec 11` on the card and on the drag preview, and `Overdue · Dec 7` when overdue; the `<time>` element keeps the exact `yyyy-MM-dd` in `dateTime` (F13).
- [x] Month and day are read from the string's parts, never through a `Date`, so no timezone can shift the day; a value that is not a due date is shown as it arrived.
- [x] Declined by Pedro on 2026-12-12, not to be re-proposed: F4 (lane contrast), F5 (card chrome), F9 (`Custom` label), F11 (two headings), F16 (`Full` pill announcement).

**Verification:**
- [x] Tests pass: FE (`npm run typecheck`, `npm run lint`, `npm test` 242 tests, 0 failures; coverage 98.58% lines (628/637), above the 98.40% ratchet; `npm run build`). BE unchanged.
- [x] Live Playwright pass against the real back end and Vite, 1280×900: 6 checks — a card due 2026-12-10 reads `Overdue · Dec 10` and one due 2026-12-20 reads `Dec 20`, both with the exact value on `dateTime`, and no ISO date is visible anywhere on the board.
- [x] Screenshot: `.impeccable/review/f13/card-dates.png`.
- [x] Floor review: no suppressions, stubs, skipped tests, coverage exclusions or tracked secrets.

**Dependencies:** Task 23

**Files likely touched:**
- `frontend/src/lib/dueDate.ts` (new) and its test
- `frontend/src/components/DueDate.tsx`, `Card.test.tsx`
- `frontend/src/features/card/CardDragPreview.test.tsx`, `DESIGN.md`

**Estimated scope:** S (5 files plus a test)

## Task 30e: Remaining board view findings

**Description:** Fix the critique findings Pedro did not decline: F6 (card body drag), F7 (retry a failed load), F8 (description on the card), F10 (keyboard hint clipped by the lane scroller), F12 (one control scale), F15 (lane-shaped loading), F18 (focus after a delete and after a dialog). F14 (undo) is out of scope per `SPEC.md` and F19 (shortcuts) needs a product decision; both are recorded below. Front-end only: no API, rule or error-code change.

**Acceptance criteria:**
- [x] F6: a mouse press on the card body drags it; a press that lands on a control stays with that control, and touch still scrolls the lane (`lib/dragActivator.ts`).
- [x] F7: a failed board load shows the server's message and a `Retry` that refetches, instead of a dead end.
- [x] F8: a card with a description shows one clamped line of it, so a described card is recognisable at a glance.
- [x] F10: the keyboard hint is portalled to the body with fixed positioning, so the lane's scroll container cannot clip it on the last card of a long lane.
- [x] F12: every button is 32px; the card's Edit and Delete drop the 28px compact size. The 44px grip stays as the documented touch target, and `DESIGN.md` records the scale.
- [x] F15: three lane-shaped skeletons and a title placeholder hold the layout while the board loads; the state is announced as `Loading board…`.
- [x] F18: closing any dialog returns focus to the control that opened it. Fixed in the vendored `dialog.tsx` and `alert-dialog.tsx`, which had no `Dialog.Trigger` for Radix to restore to. A deleted card hands focus to its lane heading, a deleted column to the board region, a deleted board to the `Boards` heading.
- [x] F14 not built: `SPEC.md` lists undo/redo as deferred to V2, and "Never build anything in Out of Scope" applies. Revisit only by changing the spec.
- [x] F19 not built: accelerators need a lane-scoping rule and a place to be discovered; a hidden shortcut is worse than none. Left as a decision for Pedro.

**Verification:**
- [x] Tests pass: FE (`npm run typecheck`, `npm run lint`, `npm test` 255 tests, 0 failures; coverage 98.64% lines (655/664), up from the 98.58% ratchet; `npm run build`). BE unchanged.
- [x] Live Playwright pass against the real back end and Vite, 1280×900: 14 checks — skeleton then a failed load then `Retry` against an intercepted board request, the description line, the hint portalled outside the lane and inside the viewport on the last card of a scrolling lane, a body drag sending the move, a control press still opening the dialog, focus back on the trigger after Escape, and focus on the lane heading after a delete.
- [x] Screenshots: `.impeccable/review/rest/` (skeleton, load error, the hint, the board after a delete).
- [x] Floor review: no suppressions, stubs, skipped tests, coverage exclusions or tracked secrets.

**Dependencies:** Tasks 23, 24, 28

**Files likely touched:**
- `frontend/src/components/{BoardView,Card,Column,BoardList,BoardHeader}.tsx`
- `frontend/src/components/ui/{dialog,alert-dialog}.tsx`
- `frontend/src/lib/dragActivator.ts` (new)
- Their tests, `DESIGN.md`

**Estimated scope:** L (9 files plus tests)

## Task 30f: Final polish pass (Impeccable `polish`)

**Description:** The last quality pass before the E2E and finish tasks, run with Impeccable `polish` on the board view surface. Every change is refinement of the committed world: no palette, type, layout or copy change that the surface brief does not already state. Front-end only: no API, rule or error-code change, and nothing Pedro declined in Task 30e is re-proposed.

**Acceptance criteria:**
- [x] The board header row is centred on the title's optical centre instead of top-aligned, so the back button, sort switch and board actions no longer float above the name. The switch-to-actions gap tightens to 8px; nothing moves.
- [x] Dark cards are seated: the card recipe keeps its offsets and blur but draws them in black on the dark ground, where a slate shadow was invisible. The lifted preview deepens the same recipe. `DESIGN.md` records both.
- [x] A field inside a dialog is a field on dark: the new `--field` token replaces `--background` on `Input` and `Textarea`, so a near-black fill no longer erases the field against the card-coloured dialog. The date picker's native glyph is tinted from Muted Ink and inverted on dark. Light is unchanged.
- [x] The theme menu is sized to its labels instead of the 32px icon trigger (the vendored default was `w-(--radix-dropdown-menu-trigger-width)`).
- [x] Dialog and alert-dialog titles no longer clip a descender (`leading-none` removed), so "Delete column?" and "Rename board" sit whole.
- [x] The quiet Edit/Delete actions on a card, lane header and board header fill on press as well as hover, because a touch press on a card belongs to the lane's scroller. Focus-visible is unchanged and was measured at every tab stop. The add-lane tile drops the off-palette `hover:border-primary/40`, which contradicted `DESIGN.md`'s "only dashed control".
- [x] The board list gets its own hierarchy: `Boards` at the Heading step, 32px below the app title, with the rows running to the page measure; the toast takes the 6px control radius.
- [x] Carried forward, never fixed in this pass: the modal dim layer (P2 #4, the backdrop blur is the deliberate treatment), the 536 kB chunk (P3 #6, no performance target), and the straight quotes in the WIP message (`SPEC.md` documents that exact message). Each one needs a decision, so the pass left all three as they were.

**Verification:**
- [x] Tests pass: FE (`npm run typecheck`, `npm run lint`, `npm test` 255 tests, 0 failures; coverage 98.64% lines (655/664), unchanged); `npm run build` (the 500kB chunk warning is the declined P3). BE `./mvnw test` 175 tests, 0 failures.
- [x] Live pass against a seeded H2 database on `127.0.0.1:8092` and Vite on `127.0.0.1:5191`: the board and list at 320, 390, 768, 1024 and 1440 in both themes; a real 409 refusal, a drag in flight, the sorted view, an empty board, open dialogs and the theme menu; and a keyboard walk (tab order, focus ring at every stop, dialog round trip, menu). No console errors apart from the expected 409 response line; no page or document overflow at any width; the 390px lane peek measured 16px.
- [x] `npm run test:e2e` (3 specs) passes against a Vite server on `127.0.0.1:5191`; captures are kept under `/tmp/opencode/polish/shots/`.
- [x] Detector: one finding, `overused-font` at `frontend/src/index.css:7`, which is the Geist face `DESIGN.md` pins; no new finding from this pass.
- [x] Floor review: no suppressions, stubs, skipped tests, coverage exclusions or tracked secrets; `DESIGN.md` updated for the field token, the dark shadow recipe, the press state, the toast radius and the board list heading.

**Dependencies:** Tasks 22a-30e

**Files likely touched:**
- `frontend/src/index.css`
- `frontend/src/components/{BoardView,BoardHeader,BoardList,Card,Column,ThemeToggle}.tsx`
- `frontend/src/components/ui/{dialog,alert-dialog,sonner}.tsx`
- `frontend/src/features/card/CardDragPreview.tsx`
- `DESIGN.md`

**Estimated scope:** M (12 files)

## Checkpoint E: UI complete (Tasks 22a-30)
- [x] FE passes (typecheck, lint, test, build) and BE passes (FE 234 tests, 0 failures, 2026-12-11; BE 175 tests, 0 failures, 2026-12-11)
- [x] Manual walkthrough against the real back end: create board, add cards, fill a column, rejected drop, mouse and keyboard drag, all three sort modes, every delete confirmation
- [x] Visual review with Impeccable: critique on the board view (2026-12-08); findings triaged in Task 30a (F1–F9, F11 and F12 fixed; F10 declined as a warning-mode conflict)
- [x] Second board view critique (2026-12-11, 23/40): F2 and F1 fixed in Task 30c, F13 in Task 30d, F6, F7, F8, F10, F12, F15 and F18 in Task 30e; F4, F5, F9, F11 and F16 declined by Pedro (2026-12-12); the sorted-view note and the F3 statement withdrawn at his request. Open: F19 (shortcuts), and F14 is deferred to V2 by `SPEC.md`.
- [x] Impeccable audit with findings triaged and recorded (advisory for V1, per `CONSTRAINTS.md`), and `shot` at 320, 768, 1024 and 1440: findings in Task 30b (both P1s, P2 #1-3 and P3 #5/#7 fixed; P2 #4 and P3 #6 declined; straight quotes left to the SPEC contract)
- [x] No client-side rule decisions: the client does not sort and does not block drops on fill level; the only client-side block is the spec's sorted-mode within-column rule (UI-6)
- [x] Floor review of the whole diff (no suppressions, stubs, skipped tests, coverage exclusions or tracked secrets; gitleaks' two findings are the untracked, gitignored Impeccable seed JSON in `.impeccable/questions/seeds/`)
- [x] Run osv-scanner (osv-scanner scan source -r .) and report findings. (`No issues found`, 2026-12-08)
- [x] Review with Pedro before proceeding

---

# Phase 6: End-to-end and finish

## Task 31: E2E profile and main flow

**Description:** Add the `e2e` back-end profile with an in-memory H2, so each back-end start is a fresh database, and cover the create-to-drag flow and the rejected drop. Playwright itself was installed in Task 22a.

**Acceptance criteria:**
- [x] `npm run test:e2e` (from `frontend/`) passes against a back end started with the `e2e` profile; each spec creates its own board through the API so specs do not share state. (`application-e2e.yml`: in-memory H2 in a throwaway temp dir, `server.address` 127.0.0.1 inherited; specs run in sequence on one back end and start from the page's own empty list; the suite passed 6/6 for six consecutive runs. The documented proxy sends `/api` to 8080, so the passing runs used throwaway Vite and Playwright configs outside the repo pointing at the profile on 18080, leaving the dev back end on 8080 untouched.)
- [x] Create board, add cards, drag a card to another column with the mouse; it is still there after a page reload. (`main-flow.spec.ts`: a real pointer drag sends the move, the server agrees, and the card is in the target after the reload; a second test runs the whole flow from the empty list, creating the board and card in the browser.)
- [x] Dropping into a full column shows the message and the card returns to its start (UI-3). (`main-flow.spec.ts`: the toast reads `Column 'In Progress' is full (3/3).`, the card is back in `Done`, and the server still holds both columns unchanged. Proven able to fail: with the refusal toast and re-sync removed from `useMoveCard`, the spec fails on the missing message.)

**Verification:**
- [x] Tests pass: `npm run test:e2e` (6 specs: 3 main-flow plus the smoke and theme specs, 6 passed), BE `./mvnw test` 175 passed, FE typecheck, lint, 255 tests and build all pass; FE coverage unchanged at 98.64% lines
- [x] Build succeeds: FE (`vite build`)
- [x] Manual check: Playwright browsers were already installed (`~/.cache/ms-playwright`), so no download step was needed
- [x] Screenshots: the created board after the mouse drag and after a page reload, and the rejected drop, at 320, 768, 1024 and 1440, light and dark, saved in `.impeccable/review/31/` with a README naming each file (24 captures; the README records that the 320 after-drag and refused-drop captures use the API move and a 768×640 window because one lane is wider than 320px)

**Dependencies:** Tasks 21, 29, 30

**Files likely touched:**
- `frontend/e2e/main-flow.spec.ts`, `frontend/e2e/helpers.ts`
- `frontend/package.json` (`test:e2e` script, if not already added in 22a)
- `backend/src/main/resources/application-e2e.yml`

**Estimated scope:** M (5-6 files)

## Task 32: Two-tab, sorted-view and keyboard E2E

**Description:** The remaining spec scenarios that only a running app can show.

**Acceptance criteria:**
- [x] Two-tab: both tabs load a board; tab A fills the last slot of `In Progress`; tab B (stale) drops into it, sees the refusal message, the card returns, and tab B re-syncs to show the column as full (WIP-6, UI-3). (`two-tab.spec.ts`: one browser context, two pages; tab B still shows `2/3` after tab A's create, the drop returns `Column 'In Progress' is full (3/3).`, the card is back in `Done`, and tab B then shows `3/3`, `Full` and the card tab A created; the server never took the card.)
- [x] Sorted view: in `priority` mode a within-column drag does nothing and a cross-column drag lands the card at the bottom of the target column. (`sorted.spec.ts`: the within-column drop sends no move, the whole board JSON is unchanged and the info toast names the mode; the cross-column drop of the low-priority card leaves `In Progress` at `Busy one (0), Busy two (1), Later polish (2)` and `To Do` at `Urgent fix (0), Medium work (1)`, with the assertive outcome reading `Moved to In Progress, position 3 of 3.`)
- [x] Keyboard: a card is moved to another column using the keyboard only (UI-7). (`keyboard.spec.ts`: focus the grip, `Space` to lift, `ArrowRight` to the next lane, `Space` to drop; no pointer event anywhere, the polite region names `In Progress`, and the outcome is `Moved to In Progress, position 1 of 1.`)

**Verification:**
- [x] Tests pass: `npm run test:e2e` (with the back end running). 9/9 specs passed twice in a row against the `e2e` profile on `127.0.0.1:18080` through a throwaway Vite server, using a throwaway config that mirrors the repo's (`fullyParallel: true`, `workers: 1`) and points at those servers; the dev back end on 8080 was not touched, because the documented proxy would have aimed the suite at the dev file database. Each new spec was proven able to fail: removing the failed-move re-sync made the two-tab spec stay at 2 cards, unblocking sorted within-column drops removed the info toast, and dropping the `KeyboardSensor` left the polite region empty.
- [x] Build succeeds: FE (`npm run typecheck`, `npm run lint`, `npm run test` 255 tests, `npm run build`; the 539 kB chunk warning is the declined P3). BE `./mvnw test` 175 tests, 0 failures, unchanged.
- [x] Manual check: the two full-suite runs above were consecutive and both 9/9.
- [x] Screenshots: the two-tab refusal and re-sync, the sorted-mode within-column no-op and cross-column result, and the keyboard-only move, at 320, 768, 1024 and 1440, light and dark, saved in `.impeccable/review/32/` with a README naming each file (40 captures; the 320 captures use the keyboard path because one lane is wider than the viewport, and the two-tab and sorted captures wait for the drag overlay and toast to settle).

**Approved change (Pedro, 2026-12-12):** `frontend/playwright.config.ts` now sets `workers: 1`. Five spec files share one back end and `main-flow.spec.ts` clears the board list in `beforeEach`; under the default worker count the new board-creating specs collided with that wipe (reproduced with `--workers=5`: `main-flow` failed and its serial siblings were skipped). One worker keeps each spec's boards its own; the suite takes about 25 s. The new specs never clear the list, so they also run safely in any order.

**Dependencies:** Task 31

**Files likely touched:**
- `frontend/e2e/two-tab.spec.ts`, `frontend/e2e/sorted.spec.ts`, `frontend/e2e/keyboard.spec.ts`

**Estimated scope:** M (3 files)

## Task 33: Final audit, README and traceability

**Description:** Document the commands, run the whole bar once, and map every spec criterion to a named test.

**Acceptance criteria:**
- [x] `README.md` documents install, run, test and E2E commands exactly as in `SPEC.md`; the app runs locally from those commands only and the server is reachable only from localhost (Q-2). (`README.md`: requirements, two-terminal run, the exact `./mvnw` and `npm` commands, and the `e2e`-profile command the suite needs; `application.yml` keeps `server.address: 127.0.0.1`; `ss -ltn` showed `127.0.0.1:8080` only.)
- [x] `./mvnw verify`, `npm ci`, typecheck, lint, test, build and `npm run test:e2e` all pass with zero skipped tests; a search finds no `@Disabled`, `.skip` or `.todo` (Q-1). (BE 188 tests, 0 failures/errors/skipped, 13 `stress`; FE 255 tests, 0 failures; typecheck, lint and build pass; E2E 9 passed. The skip search returned no matches in source. The E2E suite ran unchanged against an isolated `e2e` back end on 18080 and Vite on 5174 because a dev server held 8080/5173; the repo config was not modified.)
- [x] `tasks/traceability.md` lists every Success Criteria ID with at least one named test; WIP-8 is confirmed by checking that no endpoint accepts a bypass parameter. (All 29 IDs mapped; the WIP-8 audit records that controllers have no `@RequestParam`/`@ModelAttribute`, every body is a typed record with no `force`/`override`/`bypass` field, and the four bypass tests pass.)

**Verification:**
- [x] Tests pass: all of the above, run from a clean checkout (working tree clean before the docs; BE `./mvnw clean verify` BUILD SUCCESS, 188 tests; FE 255 tests, coverage 98.64% lines (656/665); E2E 9 passed)
- [x] Build succeeds: FE (`npm run build`, 539.60 kB chunk warning is the declined P3) and `./mvnw verify`
- [x] Manual check: `ss -ltn` shows the back end on `127.0.0.1:8080` only (no `0.0.0.0`)
- [x] Screenshots: the finished app's board list and board view at 320, 768, 1024 and 1440, light and dark, saved in `.impeccable/review/33/` with a short README naming each file (16 captures, plus the audit finding below)
- [x] Audit finding fixed: a focus-after-delete race in `Card.tsx` and `BoardHeader.tsx` (rAF before the React commit) failed the focus tests 2 of 6 loaded runs; `flushSync` commits first, and the tests pass 2 of 2 loaded and 4 idle runs. No test or assertion was weakened.


**Dependencies:** Task 32

**Files likely touched:**
- `README.md`, `tasks/traceability.md`
- `CONSTRAINTS.md` (only if the Measured table needs a final update)

**Estimated scope:** S (2-3 files)

## Checkpoint F: V1 complete
- [x] Every Success Criteria ID in `SPEC.md` is met and traced to a test (all 29 IDs in `tasks/traceability.md`; every named back-end method and front-end/E2E title in that file exists in the suite, checked 2026-12-12)
- [x] All checks pass from a clean checkout; the Floor holds across the full diff (working tree clean; BE `./mvnw clean verify` 188 tests/0 skipped, FE `npm ci`, typecheck, lint, 255 tests at 98.64% lines, build, E2E 9 passed; no suppressions, stubs, skipped tests, coverage exclusions or `FreezingArchRule`; gitleaks' only findings are the untracked, gitignored Impeccable seed JSON under `.impeccable/questions/seeds/`)
- [x] No row was added to the `CONSTRAINTS.md` Exceptions table without discussion (table still holds only `none`; coverage ratchet entries moved up, never down)
- [x] Run osv-scanner (osv-scanner scan source -r .) and report findings. (`No issues found`, 2026-12-12: 10 Maven and 367 npm packages scanned)
- [x] Ready for review by Pedro
