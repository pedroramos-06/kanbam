# Kanban Board with Server-Enforced WIP Limits

A localhost Kanban board where every column has a **hard WIP limit enforced by the server** — not
by the UI, not by a second tab, and not by a direct API call. Two requests racing for the last open
slot produce exactly one success; the other gets `409 WIP_LIMIT_EXCEEDED`.

React + TypeScript front end, Spring Boot + Java back end, H2 in file mode, Flyway migrations.
Single user, no login, bound to `127.0.0.1` only.

The rules and the API contract live in [`SPEC.md`](SPEC.md). The quality bar is
[`CONSTRAINTS.md`](CONSTRAINTS.md), the visual contract is [`DESIGN.md`](DESIGN.md), and the V1 task
plan and checklist are archived in [`tasks/archive/v1/`](tasks/archive/v1/).

## Why this project exists

This is a learning project for **agentic coding**: building a real feature with an AI agent whose
work can be checked rather than trusted. The board is deliberately small so the interesting part is
the process around it — a written spec, a written quality bar, and tests that prove the hard rule
instead of describing it.

The repo carries that process as files:

- [`SPEC.md`](SPEC.md) — rules and API contract, written before the code.
- [`CONSTRAINTS.md`](CONSTRAINTS.md) — the quality bar: floor rules, thresholds, no suppressions.
- `tasks/plan.md` / `tasks/todo.md` — the current cycle's decisions and acceptance criteria;
  `tasks/archive/v1/` keeps closed cycles read-only.
- [`tasks/traceability.md`](tasks/traceability.md) — every spec criterion mapped to a named test.
- [`AGENTS.md`](AGENTS.md) — how an agent is expected to work in this repo.
- `.agents/skills/verify-kanban/` — live-app verification skill and feature map: drive the real
  UI/API and capture proof under ignored `artifacts/`.
- `.agents/skills/verify-placement/` — TLA+ model and check for placement invariants I1/I2/I3 and
  deadlock freedom.

The WIP rule is the testable core: it is enforced in one place, under a database lock, and the
concurrency tests are only trusted once they have been shown to fail with the lock removed. No rule
is enforced only in the UI, and no check is skipped to reach green.

Tooling and process:

| Item | Detail |
|---|---|
| Harness | <picture><source media="(prefers-color-scheme: dark)" srcset="https://cdn.simpleicons.org/opencode/ffffff"><img src="https://cdn.simpleicons.org/opencode/000000" alt="" width="16" height="16"></picture> OpenCode |
| Model | <img src="https://cdn.simpleicons.org/deepseek" alt="" width="16" height="16"> DeepSeek V4.1 Flash 1017 |
| Workflow | Spec first, then plan and todo; tasks in order, tests before "done" |
| Verification | `scripts/check.sh` (fast, task, full) locally; the same bar in CI |
| Live-app verification | `verify-kanban` skill: isolated e2e instance, real Playwright/API flows, proof in ignored `artifacts/` |
| Formal verification | `verify-placement` skill: TLA+ 1.7.4/TLC model of concurrent placement (31,257 states, ~2 s); results read with `statechart` |

## Requirements

- Java 21 or newer (the build targets Java 21)
- Node.js 22.12 or newer (Vitest 5 supports 22.12+, 24 and 26+; verified on 26.13.0)
- TLA+ tools 1.7.4 via `mise` (or set `TLA_TOOLS_JAR` to `tla2tools.jar`) for the formal placement check

No database server is needed: H2 runs in file mode and creates `backend/data/` on first start.

## Run it

Start the back end and the front end in two terminals.

```bash
# Terminal 1 — back end on http://127.0.0.1:8080
cd backend
./mvnw spring-boot:run

# Terminal 2 — front end on http://localhost:5173
cd frontend
npm ci
npm run dev
```

Open <http://localhost:5173>. Vite proxies `/api` to the back end, so there is no CORS setup.
The back end is reachable only from localhost.

## Test it

```bash
# Back end (run from backend/)
./mvnw test          # fast loop; skips the long `stress` concurrency tests
./mvnw verify        # full check; includes the `stress` tests

# Front end (run from frontend/)
npm ci
npm run typecheck
npm run lint
npm test
npm run build
```

`npm test` runs the Vitest suite; `npm test -- --coverage` also writes `frontend/coverage/`.

### End-to-end tests

The Playwright suite needs the back end running with the `e2e` profile, which uses a fresh
in-memory H2 database on every start. The suite starts Vite itself (see
`frontend/playwright.config.ts`).

```bash
# Terminal 1 — back end with a throwaway database
cd backend
./mvnw spring-boot:run -Dspring-boot.run.profiles=e2e

# Terminal 2
cd frontend
npm run test:e2e
```

Playwright browsers are installed once with `npx playwright install chromium`.

### Formal verification check

```bash
.agents/skills/verify-placement/scripts/check
```

Exit `3` means covered placement code changed since the recorded sync commit: review the model,
rerun, and only then move the sync commit. A TLC violation is a real finding — read it with the
`statechart` skill.

## Quality bar

The bar itself is [`CONSTRAINTS.md`](CONSTRAINTS.md). These commands install and run it locally:

```bash
bash scripts/setup-hooks.sh   # once per clone: points git at scripts/hooks/
bash scripts/check.sh fast    # floor + secrets on staged work, under 5 s
bash scripts/check.sh task    # types, lint, tests, coverage on changed lines
bash scripts/check.sh full    # everything CI runs except Playwright, plus Semgrep and OSV
```

`setup-hooks.sh` runs the fast stage on every commit. `check.sh task` is what "done" means.
CI (`.github/workflows/constraints.yml`) runs the same bar, plus the `stress` tests and Playwright.

## Project layout

```
backend/src/main/java/com/example/kanban/
  board/ column/ card/   entity, repository, service, controller, DTOs per feature
  placement/             the only place that enforces WIP limits and ordering
  common/error/          error codes, exception types, global handler
backend/src/main/resources/db/migration/   Flyway migrations
backend/src/test/java/…/architecture/      ArchitectureTest (ArchUnit)

frontend/src/api/        typed client and TanStack Query hooks
frontend/src/components/ UI (vendored shadcn/ui primitives in components/ui/)
frontend/src/features/   board, column and card feature code
frontend/src/lib/        pure helpers (drop targets, overdue check, due-date format)
frontend/e2e/            Playwright specs

scripts/                 floor guard, check stages, pre-commit hook
.agents/skills/verify-kanban/     live-app verification skill + feature map
.agents/skills/verify-placement/  TLA+ model, config and check for placement invariants
.github/workflows/       the CI bar
```

Every change to a card's column or position, a column's `wipLimit`, or a column's card count goes
through `placement/` in one transaction with a pessimistic lock on the column row. The front end
never decides whether a move is allowed; it displays the server's answer.

## Data

The dev database is `backend/data/kanban.mv.db` and is gitignored. Delete `backend/data/` to start
from an empty database; Flyway recreates the schema on the next start.
