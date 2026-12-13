# Spec: Kanban Board with Server-Enforced WIP Limits — V1

Status: approved
Source: `kanban-board.md` (Intent, confirmed with an explicit yes)

---

## Objective

Build a localhost Kanban app, with a React + TypeScript front end and a Spring Boot + Java back end, where every column has a **hard WIP (Work-in-Progress) limit enforced by the server**. The project is a learning and portfolio piece. It also tests agent-driven development on something that ends as a finished product worth showing, so the WIP rule is the hard, testable core.

**User:** a single person, no login, running everything on their own machine.

**What the user can do**
- Create, edit and delete boards, columns and cards (multiple boards).
- Give each column a WIP limit and see how full it is.
- Drag cards between columns and reorder them inside a column.
- Switch a board between three sort modes: `custom`, `date`, `priority`.

**Card fields:** title, description, due date, priority (`low`, `medium`, `high`, `urgent`).

**Why the WIP rule is the heart of the project:** no column may ever hold more cards than its limit. Not through the UI, not from a second browser tab, not from a direct API call, and not when two requests race for the last open slot. There is no soft mode, warning mode, force flag or "over limit" state.

**What "done" looks like:** a polished UI, a rigorous back end, data that survives restarts, and a test suite that proves the WIP invariant, including under concurrency.

### Decisions and assumptions (items marked ✔ were confirmed by the human)

1. Java 21 LTS, Maven (with wrapper), Spring Boot latest stable (exact version pinned at scaffold time).
2. ✔ Persistence is **H2 in file mode** with Flyway migrations. It is zero-setup and survives restarts.
3. ✔ Front end uses Vite, React, strict TypeScript, `@dnd-kit` for drag and drop, TanStack Query for server state, Tailwind CSS for styling.
4. The Vite dev server proxies `/api` to the back end, so no CORS configuration is needed. The back end binds to `127.0.0.1` only.
5. ✔ **Sort mode is stored on the board** (server-side), so the server knows the active view and can enforce the sort-time movement rule even for non-UI clients.
6. ✔ A new card is added at the **bottom** of the column's custom order. A card moved to another column during a sort also lands at the **bottom** of that column's custom order.
7. Cards move only between columns of the **same board**.
8. WIP limit is a **required integer from 1 to 99**. There is no "unlimited" column.
9. ✔ A new board is created with **three default columns**: `To Do` (limit 10), `In Progress` (limit 3), `Done` (limit 10). Columns are shown in creation order.
10. ✔ Deleting a board or a column **cascades** to its columns and cards, after a UI confirmation that states how many cards will be deleted.
11. Due date is a calendar date with no time of day. A card is **overdue** when its due date is before today's local date, so a card is not overdue on its due day.
12. Base package is `com.example.kanban` (rename freely before scaffolding).
13. ✔ The UI layer uses **shadcn/ui** (Radix primitives vendored into `frontend/src/components/ui/`), `lucide-react` for icons and `tw-animate-css` for motion. Motion is CSS keyframes driven by Radix state; there is no JavaScript animation library.
14. ✔ The visual direction is recorded in `DESIGN.md` at the repo root (palette, type, spacing, radius, motion and component rules) and fixed in Task 22a before any product UI is built. `PRODUCT.md` points at this spec and does not restate it.

---

## Tech Stack

| Layer | Choice |
|---|---|
| Back end | Java 21, Spring Boot (Web, Validation, Data JPA), Flyway, H2 (file mode) |
| Back-end tests | JUnit 5, Spring Boot Test, MockMvc |
| Front end | React, TypeScript (`strict: true`), Vite |
| Front-end libs | `@dnd-kit` (drag and drop, including keyboard sensor), TanStack Query, Tailwind CSS, shadcn/ui on Radix primitives (vendored in `src/components/ui/`), `class-variance-authority` and `cn` (component variants and class merging), `lucide-react` (icons), `tw-animate-css` (CSS keyframe motion), `sonner` (toasts) |
| Front-end tests | Vitest + React Testing Library; Playwright for end-to-end |
| Runtime | Back end on `127.0.0.1:8080`, front end on `localhost:5173` |

All versions are pinned exactly (`pom.xml`, `package.json` + lockfile). New dependencies beyond this table require approval (see Boundaries).

---

## Commands

```
# Back end (run from backend/)
Dev:        ./mvnw spring-boot:run
Test:       ./mvnw test
Full check: ./mvnw verify

# Front end (run from frontend/)
Install:    npm ci
Dev:        npm run dev
Build:      npm run build
Typecheck:  npm run typecheck        # tsc --noEmit
Lint:       npm run lint
Unit tests: npm test
E2E tests:  npm run test:e2e         # needs the back end running on a fresh test database
```

Coverage thresholds and any other quality gates are defined later in `CONSTRAINTS.md`, not here.

---

## Project Structure

```
SPEC.md                  → this document
CONSTRAINTS.md           → quality bar (created in a later step)
AGENTS.md                → agent instructions (created in a later step)
tasks/                   → plan.md, todo.md for the current cycle; archive/<version>/ for closed ones

backend/
  pom.xml
  data/                  → H2 database files (gitignored)
  src/main/java/com/example/kanban/
    board/               → Board entity, repository, service, controller, DTOs
    column/              → Column entity, repository, service, controller, DTOs
    card/                → Card entity, repository, service, controller, DTOs
    placement/           → THE single place that enforces WIP + ordering rules
    common/error/        → error codes, exception types, global handler
  src/main/resources/
    application.yml
    db/migration/        → Flyway migrations (never edit an applied one)
  src/test/java/…        → unit, integration, concurrency tests

frontend/
  src/api/               → typed API client + TanStack Query hooks
  src/components/        → Board, Column, Card, badges, dialogs, toasts
  src/features/          → board / column / card feature code
  src/lib/               → pure helpers (overdue check, priority styling)
  src/**/*.test.tsx      → component and unit tests
  e2e/                   → Playwright specs
```

**Architectural rule:** every operation that changes which column a card is in, how many cards a column has, or a column's limit goes through `placement/`. Controllers hold no business rules. The front end never decides whether a move is allowed. It only displays what the server decides.

---

## Domain Model and Rules

**Entities**
- **Board:** `id`, `name`, `sortMode` (`custom` | `date` | `priority`, default `custom`).
- **Column:** `id`, `boardId`, `name`, `wipLimit`.
- **Card:** `id`, `columnId`, `title`, `description`, `dueDate`, `priority`, `position` (custom order).

**Field validation**

| Field | Rule |
|---|---|
| Board name | required, trimmed, 1–60 chars |
| Column name | required, trimmed, 1–40 chars |
| WIP limit | required integer 1–99 |
| Card title | required, trimmed, 1–120 chars |
| Description | optional, up to 2000 chars |
| Due date | optional, `yyyy-MM-dd` |
| Priority | required, one of `low`, `medium`, `high`, `urgent` (default `medium` in the UI) |

**Invariants (must hold after every committed operation)**
- **I1:** for every column, `cardCount ≤ wipLimit`.
- **I2:** `position` values in a column are exactly `0..n-1`, with no gaps and no duplicates (0 = top).
- **I3:** every card belongs to exactly one column, and moves stay within one board.

**WIP rule per operation**

| Operation | Server behavior |
|---|---|
| Create card in column C | Refuse if `count(C) == limit(C)`. Otherwise append at the bottom. |
| Move card into a *different* column T | Refuse if `count(T) == limit(T)`. |
| Reorder inside the *same* column | No WIP check, because the count doesn't change. Allowed even in a full column, in `custom` mode only. |
| Edit card fields | No effect on WIP. Cannot change column or position (use move). |
| Delete card | Always allowed. Frees a slot. |
| Change a column's limit | Refuse if `newLimit < count`. `newLimit == count` is allowed (the column becomes "full"). Raising is always allowed. |
| Create board | Creates the board and its three default columns in one transaction. |
| Create column | Count starts at 0, so any valid limit is fine. |
| Delete column / board | Cascade delete (after UI confirmation). |

**Concurrency requirement.** The check and the write must be one atomic step. Every operation that can change a column's count or limit runs in a single transaction that first takes a pessimistic write lock on the affected column row(s), in ascending id order to avoid deadlocks, then re-reads the count, then checks, then writes. When two requests race for the last open slot, exactly one succeeds and the other is refused with `WIP_LIMIT_EXCEEDED`. Check-then-act outside such a lock is not allowed.

**Sorting rules**
- Sorting is **only a view**. `position` (custom order) is never modified by changing or viewing a sort mode.
- `date`: due date ascending, cards with no due date last, ties by custom `position`.
- `priority`: `urgent` > `high` > `medium` > `low`, ties by custom `position`.
- The server returns each column's cards already in the active view order, and each card still carries its custom `position`.
- While the board is in `date` or `priority` mode:
  - moving a card to a **different** column is allowed, and it lands at the **bottom** of the target column's custom order (position = current count of the target column);
  - reordering within the **same** column is refused with `REORDER_NOT_ALLOWED_WHILE_SORTED`;
  - any `targetIndex` sent with a cross-column move is ignored (this keeps stale tabs working).
- In `custom` mode, a cross-column move inserts at `targetIndex` (0..count of the target column).

---

## API Contract

All paths are under `/api`. JSON in and out. Card fields and position can only be changed through the endpoints shown.

| Method | Path | Purpose |
|---|---|---|
| GET | `/boards` | List boards |
| POST | `/boards` | Create board (with the three default columns) |
| GET | `/boards/{id}` | Full board: columns (creation order) with cards in view order |
| PATCH | `/boards/{id}` | Rename, change `sortMode` |
| DELETE | `/boards/{id}` | Delete board (cascade) |
| POST | `/boards/{boardId}/columns` | Create column (name, wipLimit) |
| PATCH | `/columns/{id}` | Rename, change `wipLimit` |
| DELETE | `/columns/{id}` | Delete column (cascade) |
| POST | `/columns/{columnId}/cards` | Create card |
| PATCH | `/cards/{id}` | Edit title, description, dueDate, priority |
| DELETE | `/cards/{id}` | Delete card |
| POST | `/cards/{id}/move` | Body: `targetColumnId`, optional `targetIndex`. Returns the full updated board |

**Errors** use one JSON shape with a stable machine-readable `code`:

| Code | HTTP | When |
|---|---|---|
| `WIP_LIMIT_EXCEEDED` | 409 | Create into, or move into, a full column |
| `LIMIT_BELOW_CARD_COUNT` | 409 | New limit is lower than the column's current card count |
| `REORDER_NOT_ALLOWED_WHILE_SORTED` | 409 | Same-column reorder while the board is in `date` or `priority` mode |
| `VALIDATION_FAILED` | 400 | Bad or missing fields, invalid target index or column, cross-board move |
| `NOT_FOUND` | 404 | Unknown board, column or card |

---

## Code Style

**Conventions**
- Java: records for DTOs, constructor injection, feature packages, `PascalCase` types, `camelCase` members, bean validation annotations on request records. No Lombok.
- Business exceptions carry a typed error code and are mapped to responses in one global handler.
- TypeScript: `strict`, no `any`, function components with hooks, `PascalCase` components, `camelCase` everything else, one component per file.
- JSON uses `camelCase`. Enum values are lowercase strings (`"urgent"`).
- Database tables and columns use `snake_case`.

**Style reference (shape only, not an implementation)**

```java
public record CreateCardRequest(
    @NotBlank @Size(max = 120) String title,
    @Size(max = 2000) String description,
    LocalDate dueDate,
    @NotNull Priority priority) {}
```

```ts
export type Priority = 'low' | 'medium' | 'high' | 'urgent';
export type SortMode = 'custom' | 'date' | 'priority';

export interface Card {
  id: number;
  title: string;
  description: string | null;
  dueDate: string | null; // yyyy-MM-dd
  priority: Priority;
  position: number;
}
```

```json
{
  "status": 409,
  "code": "WIP_LIMIT_EXCEEDED",
  "message": "Column 'Doing' is full (3/3).",
  "columnId": 7,
  "limit": 3,
  "count": 3
}
```

---

## Testing Strategy

**Principle:** every rule is proven at the API level first, because the WIP guarantee must hold without the UI.

| Level | Tooling | What it covers |
|---|---|---|
| Unit (back end) | JUnit 5 | Sort comparators (date, priority, tie-breaks, null dates), position re-indexing |
| Integration (back end) | Spring Boot Test + MockMvc + in-memory H2 | Every endpoint, validation, every WIP rule (one "refused at limit" case and one "accepted at limit − 1" case each), sorting behavior, error shape |
| Concurrency (back end) | Threads + latch against the real service/DB | N parallel requests for the last open slot: exactly one succeeds, the rest get 409, final count equals the limit. Cover create vs create, move vs move, create vs move, and limit-lowering vs create. Repeat many iterations to expose races |
| Persistence | Spring Boot Test | Data written, application restarted (context or file DB reopened), data still there |
| Invariant helper | shared test utility | After every scenario, assert I1 and I2 for all columns |
| Component (front end) | Vitest + RTL | Fill level `n/limit` and "full" marker, priority badge, overdue highlight, rejection message and card rollback, reorder disabled in sorted modes |
| End-to-end | Playwright | Full create-to-drag flow; drop into a full column shows the message and the card returns; **two-tab scenario** where a stale tab drops into a column that another tab just filled; sorted-view behavior |

Test locations: `backend/src/test/java`, `frontend/src/**/*.test.tsx`, `frontend/e2e/`. Coverage thresholds come from `CONSTRAINTS.md`.

---

## Boundaries

**Always**
- Enforce WIP and ordering rules only inside `placement/`, inside one transaction with locks.
- Write or update a test for the rule before or together with the change.
- Run back-end and front-end tests (and lint/typecheck) before every commit.
- Validate all input on the server, even if the UI validates too.
- Make schema changes through a new Flyway migration.
- Return the structured error shape with a stable `code`.
- Keep the server bound to `127.0.0.1`.

**Ask first**
- Adding any dependency not listed in Tech Stack.
- Changing the database engine.
- Changing the API contract, error codes or sort/tie-break semantics.
- Adding a database schema change that alters existing tables.
- Changing CI, lint or test configuration.

**Never**
- Add an override, force flag, warning/soft mode, or any "over limit" state, in the API, the database or the UI.
- Enforce the WIP rule only in the front end, or as a check-then-act outside the lock.
- Let sorting modify the custom order.
- Remove, skip or weaken a failing test to get green.
- Edit an already-applied Flyway migration.
- Commit the `data/` directory, secrets or local config.
- Expose the server beyond localhost.
- Build anything under "Out of Scope".

---

## Success Criteria

Each item is specific and testable. IDs let tasks and tests trace back to this spec.

### WIP rule (server)
- **WIP-1:** Creating a card in a column at its limit returns 409 `WIP_LIMIT_EXCEEDED`, and no card is created.
- **WIP-2:** Moving a card into a different column at its limit returns 409 `WIP_LIMIT_EXCEEDED`, and the card stays where it was with its position unchanged.
- **WIP-3:** Lowering a limit below the current card count returns 409 `LIMIT_BELOW_CARD_COUNT`, and the old limit remains.
- **WIP-4:** Creating or moving into a column with at least one free slot succeeds. Setting a limit equal to the current count succeeds.
- **WIP-5:** Reordering inside a full column succeeds in `custom` mode.
- **WIP-6:** The rules hold for direct API calls, and for a second browser tab whose view is stale.
- **WIP-7:** With one free slot and N simultaneous competing requests (any mix of create, move, limit-lowering), exactly one succeeds, the rest are refused, and I1 holds afterward.
- **WIP-8:** No endpoint accepts a parameter that bypasses the limit.
- **WIP-9:** I1 and I2 hold after every operation in the test suite (checked by the invariant helper).

### Sorting
- **SORT-1:** `sortMode` is stored per board and returned by `GET /boards/{id}`. Default is `custom`.
- **SORT-2:** `date` returns cards by due date ascending, no-date cards last, ties by custom position.
- **SORT-3:** `priority` returns `urgent`, `high`, `medium`, `low`, ties by custom position.
- **SORT-4:** Switching modes any number of times leaves every card's custom `position` unchanged.
- **SORT-5:** In `date` or `priority` mode, a same-column reorder returns 409 `REORDER_NOT_ALLOWED_WHILE_SORTED`.
- **SORT-6:** In `date` or `priority` mode, a cross-column move succeeds (if the target has room), and after switching back to `custom` that card is at the bottom of the target column, with the other cards' relative order unchanged.

### CRUD and persistence
- **CRUD-1:** Boards, columns and cards can each be created, edited and deleted, with the validation rules above and consistent error shapes.
- **CRUD-3:** Creating a board also creates `To Do` (limit 10), `In Progress` (limit 3) and `Done` (limit 10), in that order.
- **CRUD-2:** Deleting a card, column or board leaves positions contiguous (I2) and removes dependent data.
- **PERSIST-1:** After stopping and restarting the back end, all boards, columns, cards, limits, positions and sort modes are unchanged.

### UI
- **UI-1:** Each column header shows its fill as `count/limit` (for example `3/4`).
- **UI-2:** A column at its limit is visibly marked as full, using text or an icon in addition to color.
- **UI-3:** When the server refuses a drop, the user sees a clear message naming the column and its limit, and the card returns to where it started. The board then re-syncs from the server.
- **UI-4:** Priority appears as a colored badge that also carries a text label.
- **UI-5:** An overdue due date is highlighted, and the highlight is not color-only.
- **UI-6:** Each board has a sort selector with `custom`, `date` and `priority`. In sorted modes the UI blocks within-column reordering and still allows cross-column drops.
- **UI-7:** Cards can be dragged with the mouse and with the keyboard.
- **UI-8:** Create, edit and delete flows exist for boards, columns and cards, with confirmation before any delete that removes cards.

### Quality
- **Q-1:** Back-end tests, front-end tests, lint, typecheck and the front-end build all pass, with no skipped tests.
- **Q-2:** The app runs locally with the documented commands only, and the server is reachable only from localhost.

---

## Out of Scope

**Permanently excluded (not a V2 idea)**
- Override, force or soft WIP limits, warning mode, and any "over limit" state.

**Deferred (V2 backlog)**
- Login, users and sharing: single local user only in V1.
- Deployment: localhost only in V1.
- Labels, comments and assignees: not needed to prove the core.
- Search and filtering: not needed to prove the core.
- Reminders and notifications: not needed to prove the core.
- Reordering columns: V1 shows columns in creation order.
- Moving cards between boards: V1 keeps moves inside one board.
- Real-time sync across tabs (WebSocket/SSE): V1 re-syncs on action and on rejection.
- Undo/redo, archiving, board duplication: nice-to-have polish.
- Versioning/ETags for stale-edit detection: V1 uses last-write-wins for field edits.

---

## Open Questions

None. All earlier questions were answered by the human and are recorded in the decisions list above.
