#!/usr/bin/env bash
# The three stages in CONSTRAINTS.md ("Where checks run"). That file is the source of truth;
# this script mirrors it, and the floor guard flags a diff-cover threshold lowered here.
#
#   bash scripts/check.sh fast    floor + secrets on staged work        under 5 s
#   bash scripts/check.sh task    types, lint, tests, coverage, floor    under 90 s
#   bash scripts/check.sh full    everything CI runs except Playwright, which needs the app up
#
# BASE overrides the comparison point (default origin/main).
set -euo pipefail

root="$(git rev-parse --show-toplevel)"
cd "$root"
BASE="${BASE:-origin/main}"

need() {
  command -v "$1" >/dev/null 2>&1 || {
    echo "check: '$1' is not on PATH (see CONSTRAINTS.md, Tooling)" >&2
    exit 2
  }
}

fast() {
  node scripts/floor-guard.mjs --base "$BASE"
  need gitleaks
  gitleaks git --staged --redact --no-banner
}

task() {
  fast
  ( cd frontend && npm run typecheck && npm run lint )
  ( cd backend && ./mvnw -q clean test )
  need diff-cover
  diff-cover backend/target/site/jacoco/jacoco.xml --compare-branch="$BASE" \
    --src-roots backend/src/main/java --include-untracked --fail-under=80
  ( cd frontend && npm test -- --coverage )
  # Vitest writes lcov paths relative to frontend/; diff-cover matches paths relative to the repo
  # root, so the prefix is added on a copy and the generated report itself is left alone.
  sed 's#^SF:src/#SF:frontend/src/#' frontend/coverage/lcov.info > frontend/coverage/lcov.repo.info
  diff-cover frontend/coverage/lcov.repo.info --compare-branch="$BASE" \
    --include-untracked --fail-under=80
  need gitleaks
  gitleaks git . --redact --no-banner
}

full() {
  task
  ( cd backend && ./mvnw -q verify )
  need semgrep
  # The report is written outside the tree: a JSON report inside it is a syntax error to the
  # scanner, and the gate treats any scanner error as blocking.
  semgrep scan --config p/default --metrics=off --json > /tmp/semgrep-results.json
  node scripts/quality-gate.mjs semgrep /tmp/semgrep-results.json
  need osv-scanner
  osv-scanner scan source -r .
}

case "${1:-}" in
  fast) fast ;;
  task) task ;;
  full) full ;;
  *)
    echo "usage: bash scripts/check.sh <fast|task|full>" >&2
    exit 2
    ;;
esac
