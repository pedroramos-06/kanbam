#!/usr/bin/env bash
# Points git at the checked-in hooks. Idempotent: run it once per clone, or after moving the repo.
set -euo pipefail

root="$(git rev-parse --show-toplevel)"
git config core.hooksPath "$root/scripts/hooks"
chmod +x "$root/scripts/hooks/pre-commit"
echo "hooks enabled: core.hooksPath=$root/scripts/hooks"
