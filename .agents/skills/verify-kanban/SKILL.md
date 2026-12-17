---
name: verify-kanban
description: Verify user-facing Kanban behavior in the running localhost app (React UI on localhost:5173 plus Spring Boot API on 127.0.0.1:8080). Use before declaring a user-facing change done, or when a change touches a flow in the Kanban feature map, to launch an isolated e2e-profile instance, run doctor, drive real Playwright/API flows, capture proof artifacts, and clean up.
---

# Verify Kanban

Kanban is a localhost single-user web app: a Vite + React UI with a Spring Boot + H2 API behind a Vite `/api` proxy. There is no login and no seed data. This skill drives the real UI and API, never internal setters or test-only endpoints.

The maintained feature map is [`.agents/skills/verify-kanban/features/README.md`](features/README.md). Read its index before driving, then use the matching feature file as the recipe.

## Launch

Run from the repo root:

```bash
.agents/skills/verify-kanban/scripts/verify-kanban launch
```

What it does:

- Starts the back end with the `e2e` Spring profile (`./mvnw spring-boot:run -Dspring-boot.run.profiles=e2e`), which uses a fresh in-memory H2 database and never touches `backend/data/`.
- Starts Vite for the front end using a temporary verification config (`frontend/.verify-kanban.vite.config.mjs`, clearly marked scaffolding and removed on cleanup) whose `/api` proxy points at the verification back end.
- Polls until both are usable: `GET /api/boards` returns 200 on the back end, and the front end serves `<title>Kanban</title>` and proxies `/api/boards` with 200. Empty data means `No boards yet.` is visible on `/`.
- Uses `127.0.0.1:8080` for the back end and `localhost:5173` for the front end by default. If either port is already owned by another process (for example a dev server), launch refuses and leaves it untouched. To run beside a dev server, choose free ports and a separate run directory:

```bash
KANBAN_VERIFY_BACKEND_PORT=18080 \
KANBAN_VERIFY_FRONTEND_PORT=15173 \
KANBAN_VERIFY_HOME=/tmp/kanban-verify-18080-15173 \
.agents/skills/verify-kanban/scripts/verify-kanban launch
```

The run state, process IDs and logs live in `$KANBAN_VERIFY_HOME` (default `${TMPDIR:-/tmp}/kanban-verify`). Subsequent commands read the ports from that state, so export `KANBAN_VERIFY_HOME` only if you changed it.

Teardown:

```bash
.agents/skills/verify-kanban/scripts/verify-kanban stop
```

## Doctor

Run this first whenever anything looks off:

```bash
.agents/skills/verify-kanban/scripts/verify-kanban doctor
```

It is read-only and checks:

- Back end and front end process groups recorded by this run are alive.
- Ports are owned by this run's process groups, not a foreign dev server.
- The back-end log shows the e2e in-memory H2 URL (`jdbc:h2:mem:kanban-e2e`), proving the run is isolated from `backend/data/`.
- `GET /api/boards` returns a JSON array on the back end and through the front-end proxy.
- The front end serves the `Kanban` document.
- If a browser was started, its Chromium CDP process is healthy.

It exits non-zero and prints `FAIL` lines when the instance is not worth driving.

## Drive

All commands below run from the repo root. The helper CLI is `.agents/skills/verify-kanban/scripts/verify-kanban`; its `browser` subcommand drives Playwright, and its `api` subcommand talks directly to the verification back end.

### Browser

Start a persistent headless Chromium session once per verification run:

```bash
.agents/skills/verify-kanban/scripts/verify-kanban browser start
```

Each command connects to the same browser over CDP, so page and tab state persists between commands. Real selectors and commands:

```bash
# Navigate and wait for a stable user-visible state
.agents/skills/verify-kanban/scripts/verify-kanban browser goto /
.agents/skills/verify-kanban/scripts/verify-kanban browser wait --role heading --name "Boards"

# Create a board through the UI
.agents/skills/verify-kanban/scripts/verify-kanban browser fill --label "Board name" --value "Verification board"
.agents/skills/verify-kanban/scripts/verify-kanban browser click --role button --name "Create board"
.agents/skills/verify-kanban/scripts/verify-kanban browser wait --role button --name "Verification board" --exact

# Open the board and scope actions to a lane or card
.agents/skills/verify-kanban/scripts/verify-kanban browser click --role button --name "Verification board" --exact
.agents/skills/verify-kanban/scripts/verify-kanban browser click --lane "To Do" --role button --name "New card"
.agents/skills/verify-kanban/scripts/verify-kanban browser fill --label "Title" --value "Ship the release"
.agents/skills/verify-kanban/scripts/verify-kanban browser click --role button --name "Create card"
.agents/skills/verify-kanban/scripts/verify-kanban browser wait --lane "To Do" --role article --name "Ship the release"

# Drag a card into a lane with a real pointer drag
.agents/skills/verify-kanban/scripts/verify-kanban browser drag --name "Ship the release" --into "In Progress"
.agents/skills/verify-kanban/scripts/verify-kanban browser titles --lane "In Progress"

# Assert, inspect and capture proof
.agents/skills/verify-kanban/scripts/verify-kanban browser count --lane "In Progress" --role article
.agents/skills/verify-kanban/scripts/verify-kanban browser text --role heading --name "Verification board"
.agents/skills/verify-kanban/scripts/verify-kanban browser eval 'document.title'
.agents/skills/verify-kanban/scripts/verify-kanban browser aria --path artifacts/boards/created.aria.txt
.agents/skills/verify-kanban/scripts/verify-kanban browser screenshot --path artifacts/boards/created.png
```

Browser commands: `start`, `stop`, `goto`, `reload`, `click`, `fill`, `focus`, `press`, `drag`, `wait`, `wait-gone`, `count`, `text`, `titles`, `value`, `eval`, `aria`, `screenshot`, `url`, `title`, `open-tab`, `tab-select`, `tab-list`.

Locator flags: `--role <role> --name <name> [--exact]`, `--label <text> [--exact]`, `--text <text> [--exact]`, `--placeholder <text> [--exact]`, or `--selector <css>`. Add `--dialog <accessible title>` to scope to a dialog or alertdialog (for example `--dialog "Delete board?"`), `--lane <column name>` to scope to a column section, and `--card <card title>` to scope to a card article. `fill` takes `--value`. `press` takes `--key`. `drag` takes `--name <card title>` and `--into <column name>`. `screenshot` accepts `--full-page`. For two-tab flows use `open-tab /` and `tab-select --index <n>`; `tab-list` prints the open tabs.

### API

Use the API for fixture seeding and for read-only side-effect confirmation. It bypasses the UI, prints the response body to stdout and `HTTP <status>` to stderr (so stdout stays parseable JSON):

```bash
.agents/skills/verify-kanban/scripts/verify-kanban api GET /api/boards
.agents/skills/verify-kanban/scripts/verify-kanban api POST /api/boards '{"name":"Verification board"}'
.agents/skills/verify-kanban/scripts/verify-kanban api GET /api/boards/1
.agents/skills/verify-kanban/scripts/verify-kanban api POST /api/columns/1/cards '{"title":"Seed card","priority":"medium"}'
.agents/skills/verify-kanban/scripts/verify-kanban api DELETE /api/boards/1
```

All API paths include the `/api` prefix and match `SPEC.md`. The server is the authority for WIP and ordering; never treat an API-only result as UI proof, and never weaken a journey to make it pass.

## Evidence

Proof standards:

- Exercise the real user path in the browser: click, type, drag, or use the keyboard as a user does. Use the API only for fixture setup and for a second read-only view of stored state.
- Capture the action and the resulting state, not only the final screen. For mutations, verify the side effect through a second view (usually `verify-kanban api GET /api/boards/<id>` or the card list after reload).
- For UI proof capture both a screenshot and an ARIA snapshot so names, counts and states are machine-readable; include the app identity (`Kanban`) and the board/column/card under test.
- Do not use mocks. There is no external service; everything runs locally against the verification instance.
- Report an unreachable path with the attempted command and unmet precondition. Do not report a skipped entry point as verified through a different path.

Artifacts live under the repo-root ignored directory `artifacts/<feature>/` (for example `artifacts/boards/created.png`). The feature map names literal per-feature artifact paths. Keep them there; do not commit them. Each artifact should make clear which feature ID and entry point produced it, usually from its directory and filename plus the feature file's proof bullet.

## Cleanup

```bash
.agents/skills/verify-kanban/scripts/verify-kanban stop
```

`stop` closes the browser, terminates only the process groups this run started (verified by command-line marker, never by process name), waits for the ports to free, removes the temporary Vite config, Chromium profile, logs and state directory. It never removes `artifacts/`. Because the back end uses the e2e in-memory H2 profile, stopping also discards all test boards, columns and cards; no database cleanup is needed. After cleanup, confirm the named proof artifacts still exist.

## Helpers

- `.agents/skills/verify-kanban/scripts/verify-kanban` — executable shell CLI with `launch`, `doctor`, `stop`, `api METHOD PATH [JSON_BODY]`, and `browser ...`.
- `.agents/skills/verify-kanban/scripts/browser.mjs` — executable Playwright CDP CLI invoked by `verify-kanban browser` (can also be run directly with `node`).
- Feature recipes: `.agents/skills/verify-kanban/features/README.md` and one file per feature.
