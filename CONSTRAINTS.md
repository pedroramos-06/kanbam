# Constraints

Last reviewed: 2026-12-12 by Pedro
Source: `SPEC.md` (V1).
Status: **enforced**. The fast stage runs from the pre-commit hook (`scripts/setup-hooks.sh` installs it), the task-end stage from `scripts/check.sh task`, and the full bar from `.github/workflows/constraints.yml`. Every check blocks: there is no warn-only tier. Each command below was run against a deliberate violation and a clean control before its row was called enforced. The hook can be skipped with `--no-verify`, but CI re-runs the floor and scans the whole history, so a skip shows up there.

## Floor (always enforced, no setup required)

- No new suppression comments or annotations: `@ts-ignore`, `@ts-nocheck`, `eslint-disable`, `@SuppressWarnings`, `@SuppressFBWarnings`, `// NOSONAR`, `istanbul ignore`, `nosemgrep`, `gitleaks:allow`
- No new coverage exclusions: no added `exclude` entries in the JaCoCo plugin config (`pom.xml`) or the Vitest coverage config, and no `@Generated` on hand-written classes
- No frozen or ignored architecture violations (no ArchUnit `FreezingArchRule` or violation store)
- No unimplemented stubs: `throw new UnsupportedOperationException("Not implemented")`, `throw new Error("Not implemented")`, empty `catch` blocks, a `TODO` standing where the implementation should be
- No skipped or deleted tests without a reason in the commit message: `@Disabled`, `.skip`, `.todo`, a deleted test file, assertions removed from a test that stayed
- No secrets in source
- This file does not get weakened to make a change pass. Weakening lint, test or CI configuration is also an "Ask first" change under `SPEC.md` Boundaries

## Enforced with numbers

| Dimension | Rule | Why this number | Checked by | Runs at |
|-----------|------|-----------------|-----------|---------|
| Floor guard | Zero findings | Silent loosening is the main way agent-written checks get weakened | `node scripts/floor-guard.mjs --base origin/main` | every edit, CI |
| Types (front end) | Zero type errors | `strict: true` is already a spec decision | `npm run typecheck` (in `frontend/`) | task end, CI |
| Lint (front end) | Zero errors from our config | Lint config is a spec-protected file | `npm run lint` (in `frontend/`) | task end, CI |
| Secrets (staged) | Zero findings in the index | The only content that can reach a commit; `gitleaks dir .` also reads gitignored machine-local files and would block every commit | `gitleaks git --staged --redact --no-banner` | every edit (pre-commit hook) |
| Secrets | Zero findings in committed history | Catches anything that got past the hook through `--no-verify` or a direct push | `gitleaks git . --redact --no-banner` | task end, CI |
| Coverage, back end | Changed lines ≥ 80% | High enough to force a real test, low enough to allow a config line | `./mvnw clean test` (run from `backend/`; `clean` is required or stale classes in `target/classes` inflate the denominator), then `diff-cover backend/target/site/jacoco/jacoco.xml --compare-branch=origin/main --src-roots backend/src/main/java --include-untracked --fail-under=80` | task end, CI |
| Coverage, front end | Changed lines ≥ 80% | Same | `npm test -- --coverage` (run from `frontend/`), then `sed 's#^SF:src/#SF:frontend/src/#' frontend/coverage/lcov.info > frontend/coverage/lcov.repo.info` and `diff-cover frontend/coverage/lcov.repo.info --compare-branch=origin/main --include-untracked --fail-under=80` | task end, CI |
| Architecture | Zero violations: only `placement/` may change a card's column or position or a column's `wipLimit`; controllers hold no business rules | This is the one rule the whole WIP guarantee rests on (`SPEC.md`, Architectural rule) | `ArchitectureTest` (`backend/src/test/java/com/example/kanban/architecture/`), run as part of `./mvnw test` | task end, CI |
| Security: code | Nothing at high or above | Below high is mostly noise | `semgrep scan --config p/default --metrics=off --json > /tmp/semgrep-results.json && node scripts/quality-gate.mjs semgrep /tmp/semgrep-results.json` | CI, pre-merge |
| Security: dependencies | Nothing at high or above | Same | `osv-scanner scan source -r .` | CI, pre-merge |
| Full back-end suite | All tests pass, including long-iteration concurrency tests tagged `stress` | WIP-7 must be proven before anything merges, but a stress loop is too slow for the agent loop | `./mvnw verify` | CI, pre-merge |
| End-to-end | All Playwright specs pass, including the two-tab scenario | WIP-6 and UI-3 can only be shown against a running app | `npm run test:e2e` (in `frontend/`) | CI, pre-merge |

Every row names the command that produces the verdict. A dimension with a number and no command is an aspiration, not a constraint.

## Where checks run

| Stage | Budget | What runs |
|-------|--------|-----------|
| After each edit | under 5 s | pre-commit hook: floor guard on the staged diff, `gitleaks git --staged` (measured: 1.3 s) |
| Task end | under 90 s | `scripts/check.sh task`: `typecheck`, `lint`, `./mvnw clean test` with JaCoCo, `npm test -- --coverage`, diff-cover on changed lines, `ArchitectureTest`, `gitleaks git .` (measured: 62 s) |
| CI, pre-merge | no limit | everything above, plus `./mvnw verify` (the `stress` tests), Playwright, Semgrep, OSV-scanner |

Anything that takes more than a few seconds stays out of the edit loop. Slow checks in the fast stage get switched off.

## Measured, ratcheted

| Metric | Today | Direction |
|--------|-------|-----------|
| Back-end project coverage | 99.2% lines (377/380), JaCoCo, 2026-12-12 | must not fall (tolerance 0.5%) |
| Front-end project coverage | 98.64% lines (656/665), Vitest v8, 2026-12-12 | must not fall (tolerance 0.5%) |

The 0.5% tolerance absorbs drift when an unrelated file moves the number. When a number improves, update it here. When it drops, that is the finding.

Front end: `src/main.tsx` is the uncovered file. It is the bootstrap that mounts the app, and no component test imports it. It stays in the measurement and stays uncovered: Playwright exercises it (Task 31) but does not feed the Vitest coverage number, so this baseline moves only if `main.tsx` gets a unit test.

## Deliberately not enforced

Recorded so they aren't argued per-PR. Revisit only by changing this file.

- Performance budgets: single-user localhost app, and `SPEC.md` states no performance target
- Accessibility scanning: not chosen for V1. `UI-2`, `UI-4`, `UI-5` and `UI-7` remain spec criteria, covered by component and E2E tests only
- Impeccable `audit` findings: advisory for V1, same reason as accessibility scanning above. Running `audit` and `critique` is expected; treating a P0 as a merge blocker would be a change to this file
- Visual regression and screenshot diffing: no golden images in V1. `impeccable shot` output is reviewed by Pedro at Checkpoint E, not compared automatically
- Java lint and static analysis: no such tool is in the spec's Tech Stack; adding one needs approval

## Watched in review (no tool)

- Iteration counts and thread counts of the `stress` concurrency tests are not lowered
- No new row in the Exceptions table that wasn't discussed
- Vendored `src/components/ui/` files are measured like any other changed code. They are added one component at a time, only when a task uses them, and exercised through feature tests. No coverage exclude is added for them

## Tooling these constraints rely on

Project plugins, approved under Boundaries ("Ask first") and already in the build: the JaCoCo Maven plugin, `@vitest/coverage-v8`, ArchUnit (test scope). Nothing in this file adds a runtime dependency.

Dev-machine and CI tools, never project dependencies:

| Tool | Needed by | Install |
|------|-----------|---------|
| `gitleaks` | Secrets (staged), Secrets | `~/.local/bin/gitleaks`, or the release tarball in CI |
| `diff-cover` | Coverage, back end and front end | `pip3 install --user diff-cover` |
| `semgrep` | Security: code | `pip3 install --user semgrep` |
| `osv-scanner` | Security: dependencies | `~/.local/bin/osv-scanner`, or the release binary in CI |

A missing tool exits 2 and fails the stage; it never reads as clean.

Run `bash scripts/setup-hooks.sh` once per clone to point git at `scripts/hooks/`. `bash scripts/check.sh fast|task|full` runs the same stages by hand.

## Exceptions

Maximum lifetime 90 days: long enough to plan the fix, short enough to remember. Every row needs an owner and an expiry.

| ID | Rule | Path | Reason | Owner | Expires |
|----|------|------|--------|-------|---------|
| none | | | | | |
