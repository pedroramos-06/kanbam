# Kanban verification map

This directory is the maintained source for verifying the user-facing behavior of Kanban. Read this index before driving the app, then use the matching feature file as the recipe. The feature map is the repo's verification source; when a user-facing flow changes, update the matching feature file (and this index if a feature is added or removed).

## Baseline preconditions

- Launch Kanban from the repo root with `.agents/skills/verify-kanban/scripts/verify-kanban launch`. It starts the Spring Boot back end on the `e2e` profile with a fresh in-memory H2 database and Vite for the React UI; it never touches `backend/data/`.
- Default URLs are `http://127.0.0.1:8080` (API) and `http://localhost:5173` (UI). If either port is occupied by another process, launch refuses and leaves it untouched; choose free ports with `KANBAN_VERIFY_BACKEND_PORT` and `KANBAN_VERIFY_FRONTEND_PORT` and a separate `KANBAN_VERIFY_HOME`, then export `KANBAN_VERIFY_HOME` for the rest of the run.
- Run `.agents/skills/verify-kanban/scripts/verify-kanban doctor` and require all `PASS` lines before driving. Never drive an instance this verification run did not start.
- There is no auth, no login and no seed data. A fresh launch starts with `No boards yet.` on `/`.
- Start the browser once per run with `.agents/skills/verify-kanban/scripts/verify-kanban browser start`. It uses the Playwright Chromium already installed for the repo (`frontend/node_modules/playwright`).

## Driving conventions

- Start every recipe from the baseline state unless its preconditions say otherwise. Each recipe uses its own uniquely named board so fixtures do not collide if you run more than one recipe on the same instance.
- Run every command from the repo root. Treat every command as literal; keep quoted names, roles and flags unchanged. Replace a board or column id with the id returned by `verify-kanban api GET /api/boards` or `GET /api/boards/<id>` when a command needs one.
- Prefer ARIA roles and accessible names (`--role button --name "New card"`, `--label "Title"`, `--lane "To Do"`, `--card "Ship the release"`) over CSS selectors or coordinates.
- Seed fixture data through `verify-kanban api` when a scenario needs several cards, then reload the board in the browser and drive the user path through the UI. Read back stored state through the API or a fresh page load after a mutation.
- The app has no router: reloading lands on the board list, and the board must be reopened by clicking its name.
- Delete or reset fixtures through the UI/API if you keep using the same instance; stopping the instance discards the in-memory database. Do not remove proof artifacts during cleanup.

## Proof and skip reporting

- Capture the user action and the resulting state, not only the final screen.
- UI proof includes an ARIA snapshot and a screenshot with the Kanban app identity and the affected board/column/card visible.
- Mutation proof includes a read-only second view of the stored value (`verify-kanban api GET /api/boards/<id>` or a fresh page load).
- Record the feature ID and entry point used with every artifact; put artifacts at the literal paths named in the feature file under `artifacts/<feature>/`.
- Report an unreachable path with the attempted command and the unmet precondition. Do not report a skipped entry point as verified through a different path, and never weaken a journey to make it pass.

## Feature entry contract

Each feature file starts with an H1 title and one paragraph describing the user-visible behavior. It then uses exactly four H2 sections in this order.

1. `Sub-features` lists short IDs with one line for each behavior.
2. `How to get to it (user POV)` lists every user entry point.
3. `Driving it with verify-kanban` starts with `Preconditions:` and uses labeled bullets that pair each user action with an exact command and observable result.
4. `Gotchas` lists traps that can waste or invalidate a verification run.

Keep implementation details out of the map. Name only user paths, stable handles, required state, commands, and observable proof.

## Features

- [Create and manage boards](./boards.md) covers board list empty state, create/open, rename, delete confirmation and cascade, and board-list proof (`artifacts/boards/`).
- [Manage columns and WIP limits](./columns-and-wip.md) covers create/edit/delete columns, the hard 1–99 limit, `count/limit` and `Full` indicators, and refusal to lower a limit below the card count (`artifacts/columns-and-wip/`).
- [Create, edit, and delete cards](./cards.md) covers card create/edit/delete dialogs, priority badges, overdue due dates, and persistence (`artifacts/cards/`).
- [Move cards and enforce WIP limits](./move-and-wip.md) covers mouse and keyboard moves, cross-column moves, refusal into a full column with rollback and re-sync, reorder, and the stale two-tab scenario (`artifacts/move-and-wip/`).
- [Sort cards](./sorting.md) covers `custom`, `date` and `priority` views, view-only sorting, blocked same-column reorder in sorted modes, and cross-column append at the bottom (`artifacts/sorting/`).
