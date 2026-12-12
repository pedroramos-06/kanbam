# Implementation Plan: Kanban Board with Server-Enforced WIP Limits (V1)

Source spec: `SPEC.md` (approved, V1). Quality bar: `CONSTRAINTS.md` (written-only level).
Tasks are recorded in `tasks/todo.md` (default task list target, no external tracker). Check tasks off there; the index below has no checkboxes so the two files cannot drift.

## Overview

A localhost Kanban app (React + TypeScript front end, Spring Boot + Java back end, H2 file DB) where every column has a hard WIP limit enforced by the server, through the UI, a second tab, direct API calls and concurrent requests. The plan builds the WIP core on the server first and proves it under concurrency, then finishes the rest of the API, then the UI, then end-to-end tests. 33 numbered tasks (Task 22 splits into 22a and 22b), 6 checkpoints.

## Architecture Decisions

Items marked **(plan)** are choices this plan adds where `SPEC.md` is silent. They are proposals: change them before building, not mid-build.

1. **Back end first, UI second, with one thin walking skeleton.** The spec requires every rule to be proven at the API level first. Tasks 5-7 take "create and list boards" through both stacks early, so the Vite proxy, the typed client and the test setup are proven before the heavy work.
2. **Highest risk goes first.** The `placement/` package, its pessimistic locking and the concurrency tests (Tasks 8-14) come right after the walking skeleton. If the locking approach fails on H2, we learn it at Task 11, not Task 30.
3. **Race tests live next to the operation they test**, not in a final "concurrency" task. Create-vs-create is Task 11, move races Task 14, limit-lowering-vs-create Task 15.
4. **One migration per slice. (plan)** `V1` creates `boards` and `columns` (Task 5), `V2` creates `cards` (Task 8). No task should alter an existing table; if one needs to, stop and ask (Boundaries: "Ask first"). Foreign keys use `ON DELETE CASCADE`; `wip_limit` has a `CHECK` of 1 to 99.
5. **No unique constraint on `(column_id, position)`. (plan)** Re-indexing updates can violate it mid-statement. I2 is protected by the column lock plus the invariant helper instead. Revisit if you prefer a DB-level guarantee.
6. **Every change to a card's column/position, a column's limit, or a column's card count goes through `placement/`. (plan, extends the spec's rule)** That includes column create/delete, card delete and board delete. Entities expose no public setters for column, position or `wipLimit`, so Task 10 can express the rule in ArchUnit.
7. **Locking recipe (from the spec):** one transaction, `PESSIMISTIC_WRITE` on the affected column row(s) in ascending id order, re-read count, check, write. H2 lock timeout is configured so waiting threads do not fail with a timeout error instead of a clean 409.
8. **Stress tests use the JUnit tag `stress`. (plan)** `./mvnw test` excludes them (fast loop, under 90 s); `./mvnw verify` runs them (CI, pre-merge), as `CONSTRAINTS.md` requires. Wired up in Task 11.
9. **API shape details the spec leaves open. (plan)**
   - `GET /boards` returns summaries (`id`, `name`, `sortMode`); `GET /boards/{id}` returns the full board.
   - Create/PATCH of a card or column return the created or updated object; only `move` returns the full board (as specified).
   - `PATCH /cards/{id}` takes the same four editable fields as create and replaces all four (records cannot tell "absent" from "null").
   - Unknown body properties (`columnId`, `position`, `force`, ...) are ignored and proven harmless by tests (WIP-8).
   - Unknown card in the path is 404 `NOT_FOUND`; unknown `targetColumnId` in the body is 400 `VALIDATION_FAILED`.
   - A same-column move needs `targetIndex` in `0..count-1` (the final index); a cross-column move accepts `0..count`.
   - `wipLimit` and `targetIndex` accept only JSON integer literals: `1.5`, `1e0` or `"3"` is 400 `VALIDATION_FAILED` instead of being coerced (Jackson would truncate `1.5` to `1`). A cross-column move ignores `targetIndex` only once it parses as an integer.
   - WIP errors carry different limits: `WIP_LIMIT_EXCEEDED` reports the column's current limit, `LIMIT_BELOW_CARD_COUNT` the requested (rejected) limit; `count` is the current card count in both. The front end shows `message`, so these fields are informational.
10. **Front end:** no router (not in the Tech Stack, so it would need approval); the selected board lives in React state. The client never sorts, never counts for rule decisions and never blocks a drop because a column looks full; it displays what the server returns. Rejection messages show the server's `message`. Board delete lives in the board view because the board list has no card counts for the confirmation. The UI layer is shadcn/ui on Radix primitives, `lucide-react` icons and `tw-animate-css` motion (decisions 12-15).
11. **E2E database:** a Spring profile `e2e` with an in-memory H2, so every back-end start is a fresh database (Task 31).
12. **Design contract before product UI. (plan)** Task 22 splits into **22a** (design contract and tooling) and **22b** (board view) without renumbering, so the dependency graph and Spec Coverage keep their IDs. 22a fixes palette, type, spacing, radius, motion and component rules in `DESIGN.md`, initialises shadcn/ui and installs Playwright. Every later UI task inherits those choices instead of inventing its own.
13. **shadcn/ui is vendored, not wrapped. (plan)** Components are generated into `frontend/src/components/ui/` and edited in place; there is no wrapper layer on top. Only the components a task actually uses are added, the same rule Task 3 already applies to `@dnd-kit` and Playwright. The `@/*` alias is added to `tsconfig.json` and `vite.config.ts`; Vitest resolves through the same config.
14. **Motion is CSS, not a library. (plan)** `tw-animate-css` keyframes driven by Radix `data-state` cover dialog, toast, popover and dropdown enter/exit. `@dnd-kit` owns drag transforms. A JavaScript animation library (`motion`/`framer-motion`) is deliberately not added: its only remaining niche, list reflow, collides with `@dnd-kit` writing `transform` to the same element.
15. **Impeccable replaces `frontend-design` as the design skill. (plan)** The app is an `Operate` surface, so ambition shows as precision and restraint rather than expression. `PRODUCT.md` is a pointer to `SPEC.md`; `DESIGN.md` owns the visual contract. `impeccable audit` findings are advisory for V1, matching `CONSTRAINTS.md`'s stance on accessibility scanning. `bolder`, `overdrive` and `delight` are out of scope.
16. **Both themes ship. (plan)** Light and dark token sets live in `index.css` under `:root` and `.dark`. The theme control offers System, Light and Dark, defaults to System and persists the choice in `localStorage`; a small inline script applies the resolved theme before first paint. Semantic colours are chosen per theme, never inverted. Task 22a owns the tokens and the control; later UI tasks consume tokens only.
17. **The visual direction is the category standard. (plan)** Pedro chose the standing exit over the rolled world on 2026-12-06. The craft bar is Linear, Height and Trello, and the one signature move is the segmented capacity meter in the column header. The direction contract lives in `.impeccable/surfaces/frontend-src-components-boardview-tsx.md`; `DESIGN.md` is written from the finished build, not before it.

## Standing gate for every task

A task is done when its own acceptance criteria pass **and** all of these hold:

- The checks that exist run and are reported with real results (back end: `./mvnw test` from `backend/`; front end: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` from `frontend/`). No script from `CONSTRAINTS.md` that does not exist yet is claimed as run.
- Floor review of the diff (`CONSTRAINTS.md`): no new suppression comments, coverage exclusions, frozen architecture violations, stubs, skipped or deleted tests, or secrets.
- A test for the rule was written before or together with the change.
- Definition of Done (correctness and quality): behavior verified at runtime, no dead code or debug output, no unrelated refactors.
- Pedro reviews the diff before merge.

## Task List

Details, acceptance criteria and verification for each task are in `tasks/todo.md`.

**Phase 1: Foundation**
1. Back-end scaffold
2. Error contract and global handler
3. Front-end scaffold
4. Coverage tooling (JaCoCo and `@vitest/coverage-v8`, approved)

*Checkpoint A: Foundation*

**Phase 2: Walking skeleton (boards)**
5. Boards persistence (V1 migration, entities)
6. Boards API: create with default columns, list, get
7. Boards UI: typed client, list and create

*Checkpoint B: Walking skeleton*

**Phase 3: WIP core on the server**
8. Cards persistence and invariant helper (V2 migration)
9. Create card with WIP check under lock
10. Architecture guard (ArchUnit)
11. Concurrency harness and create-vs-create race
12. Move card to a different column (custom mode)
13. Reorder card within a column (custom mode)
14. Race tests: move vs move, create vs move, reorder vs reorder

*Checkpoint C: WIP core proven*

**Phase 4: Rest of the API**
15. Column edit: rename and WIP limit, with limit-vs-create race
16. Column create and delete
17. Card edit and delete
18. Board rename and delete
19. Sort modes and view order
20. Sorted-mode movement rules
21. Persistence across restart

*Checkpoint D: API complete*

**Phase 5: UI**
22. Design contract and board view: 22a design system, tokens and tooling; 22b columns, fill, full marker
23. Card display: priority badge and overdue highlight
24. Dialog and toast infrastructure, card create and edit
25. Confirm dialog and card delete
26. Column create, edit and delete
27. Board rename and delete
28. Drag and drop (mouse and keyboard)
29. Rejected drop: message, rollback, re-sync
30. Sort selector and sorted-mode behavior

*Checkpoint E: UI complete*

**Phase 6: End-to-end and finish**
31. E2E profile and main flow ✔
32. Two-tab, sorted-view and keyboard E2E ✔
33. Final audit, README and traceability ✔

*Checkpoint F: V1 complete*

## Dependency Graph

```
1 BE scaffold ─┬─ 2 Error contract ─────────────────────────┐
               └─ 5 Boards persistence ─ 6 Boards API ──────┼─ 7 Boards UI ◄─ 3 FE scaffold
                                            │               │
                                            └─ 8 Cards persistence + invariants
                                                  └─ 9 Create card (lock) ◄─ 2
                                                        ├─ 10 Architecture guard
                                                        ├─ 11 Harness + create race
                                                        └─ 12 Move ─ 13 Reorder ─ 14 Move races (also needs 11)
                                                              │
                  ┌───────────────────────────────────────────┤
                  ├─ 15 Column edit + limit race (needs 11)   │
                  ├─ 16 Column create/delete                  │
                  ├─ 17 Card edit/delete                      │
                  ├─ 18 Board rename/delete                   │
                  └─ 19 Sort modes (needs 17, 18) ─ 20 Sorted-mode rules (needs 12, 13) ─ 21 Persistence
                                                                                            │
 UI: 22a ─ 22b ─ 23 ─ 24 ─ 25 ─ 26 ─ 27 ─ 28 (needs 12, 13) ─ 29 ─ 30 (needs 19, 20) ─ 31 ─ 32 ─ 33
```

Implementation order is the task number order; every task's dependencies have a lower number.

## Parallelization

- **Safe to run in parallel:** Tasks 1, 2 and 3 (independent scaffolds). Task 7 (UI) alongside Tasks 8-9 once Task 6 fixes the board contract.
- **Must stay sequential:** Tasks 8-14 (they all edit `PlacementService` and the migrations) and Tasks 15-20 (shared placement and board DTOs).
- **After Checkpoint D** the API contract is frozen (changing it is "Ask first"), so UI tasks 22-30 can overlap with each other only when they touch different files. One agent working in order is the default.
- **Playwright moves from Task 31 to Task 22a**, so screenshots and visual checks exist from the first UI task. Task 31 keeps only the e2e specs and the `e2e` profile.

## Risks and Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| H2 lock waits time out under N parallel requests, giving 500s instead of clean 409s | High | Configure the lock timeout (Task 11); the stress test accepts only 201 and 409 outcomes; run it before building anything on top |
| Race test passes because it cannot detect races | High | Task 11 requires a one-time check: remove the lock locally, confirm the test fails, restore |
| Deadlock when two moves cross (A to B and B to A) | High | Ascending-id locking; Task 14 tests opposite-direction moves |
| ArchUnit rule too weak to catch a real violation | Med | Task 10 requires a temporary violating call that makes the test fail, then removal |
| Agent weakens a check or test to reach green | High | Floor review every task; stress iteration and thread counts are not lowered; diff review at every checkpoint |
| Entity named `Column` clashes with `jakarta.persistence.Column`; `columns` and `position` may collide with SQL keywords | Med | Task 5 verifies the migration on H2 and renames (for example `BoardColumn`, `board_columns`) if needed |
| Spring Boot "latest stable" guessed instead of looked up | Med | Task 1 requires looking the version up and pinning it exactly |
| Error paths the global handler does not cover (405, 415, uncaught exceptions, `HandlerMethodValidationException`) return Spring's default error body, not the standard shape | Med | The handler covers business errors, bean-validation failures, unreadable bodies, type mismatches and unmapped paths. A catch-all 500 needs a new error code, which is an "Ask first" contract change; `HandlerMethodValidationException` is a dated follow-up below |
| `@dnd-kit` cannot be driven in jsdom | Med | Pure drop-target logic is unit-tested (Task 28); real dragging is proven by Playwright (Tasks 31-32) |
| Stale tab leaves the UI inconsistent after a rejection | Med | Every failed move ends with a refetch (Task 29); two-tab E2E (Task 32) |
| Playwright browser download blocked by network settings | Low | Note in Task 22a and Task 31; fix network settings or install browsers manually |
| shadcn `ui/*` files are changed lines with unreachable variant branches, pushing changed-line coverage under 80% | Med | Add components one task at a time, only when used; exercise them through feature tests; never add a coverage exclude (Floor) |
| Impeccable `audit` or `critique` findings quietly become a merge gate | Med | Advisory for V1 per `CONSTRAINTS.md`; promoting a finding to blocking means editing that file first |
| shadcn defaults read as the generic AI aesthetic the design skills warn about | Med | Identity comes from `DESIGN.md` tokens, type and layout; `ui/` components supply structure and behaviour, not style |
| Reflow animation fights `@dnd-kit` transforms on a dragged card | Med | No layout/reflow animation on draggable cards; `DragOverlay` for the dragged card; CSS keyframes only |
| A generated shadcn file needs a lint suppression to pass | Low | Fix the file or drop the component; the Floor forbids new suppressions |
| Theme flash on first paint, or contrast drifting between themes | Med | Resolved theme applied by an inline script before the bundle; semantic colours chosen per theme; contrast checked in both at 22a |

## Spec Coverage

| Spec criteria | Proven in task(s) |
|---|---|
| WIP-1, WIP-4 (create) | 9 |
| WIP-2, WIP-4 (move) | 12 |
| WIP-3, WIP-4 (equal limit) | 15 |
| WIP-5 | 13 |
| WIP-6 | every API test (direct calls); 32 (stale tab) |
| WIP-7 | 11 (create vs create), 14 (move vs move, create vs move), 15 (limit-lowering vs create) |
| WIP-8 | 9, 12, 15, 17 (extra body properties ignored); 33 (audit) |
| WIP-9 | 8 (helper), used by every integration and stress test |
| SORT-1 to SORT-4 | 6 (default), 19 |
| SORT-5, SORT-6 | 20 |
| CRUD-1, CRUD-2, CRUD-3 | 6, 9, 15-18 |
| PERSIST-1 | 21 |
| UI-1, UI-2 | 22b |
| UI-3 | 24 (create), 29, 32 |
| UI-4, UI-5 | 23 |
| UI-6 | 30 |
| UI-7 | 28, 32 |
| UI-8 | 24-27 |
| Q-1, Q-2 | every task (gate); 33 (audit) |

## Open Questions

None. Resolved by Pedro:

1. **ArchUnit** (`archunit-junit5`, test scope) is approved for Task 10.
2. **Coverage tooling:** JaCoCo and `@vitest/coverage-v8` are approved now. Task 4 stays in the plan, and coverage numbers are recorded in `CONSTRAINTS.md` at Checkpoint A.
3. **Single-card delete** keeps the confirmation prompt (Task 25, `UI-8`).
4. **shadcn/ui on Radix primitives** is approved, vendored into `src/components/ui/`, together with `lucide-react`, `tw-animate-css` and `sonner` (2026-12-06). Task 22a adds `class-variance-authority` 0.7.1 (vendored component variants), `cn` 0.5.2 (shadcn's class merge, replacing `clsx` + `tailwind-merge`) and `radix-ui` 1.8.3 (the umbrella package behind those primitives).
5. **Motion is CSS only.** `tw-animate-css` plus `@dnd-kit` transforms; no `motion`/`framer-motion` (2026-12-06).
6. **Impeccable replaces `frontend-design`.** `PRODUCT.md` is a pointer to `SPEC.md`, `DESIGN.md` owns the visual contract, `audit` findings are advisory (2026-12-06).
7. **Playwright moves to Task 22a** so Impeccable's screenshot and audit loop works from the first UI task (2026-12-06).

## Deferred follow-ups

Recorded 2026-12-05 at the Checkpoint A review. Not part of any task; do each one when its trigger fires.

| Date | Follow-up | Trigger |
|---|---|---|
| 2026-12-05 | Add a `HandlerMethodValidationException` handler to `GlobalExceptionHandler`, so constrained method parameters return the standard shape instead of Spring's default body | Before the first constrained `@PathVariable`/`@RequestParam` lands (Task 6 or later) |
| 2026-12-05 | Revisit the non-deterministic field-error message (`getFieldErrors().findFirst()`) and make it stable or list every violation | When cards or columns have several constrained fields on one request |
