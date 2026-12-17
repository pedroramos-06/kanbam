---
name: verify-placement
description: Formally verify placement invariants I1 (WIP limit), I2 (positions 0..n-1), I3 (card belongs to one column on its board) and deadlock freedom under concurrent placement transactions in the Kanban back end. Use before declaring a change done when it touches PlacementService, the column/card locking repositories, or card/column placement mutators, and whenever covered code changed after the recorded sync commit.
---

# Verify placement (TLA+ / TLC)

This skill checks the hard core of the Kanban server: every change to a card's column or position, a column's WIP limit or card count goes through `backend/src/main/java/com/example/kanban/placement/PlacementService.java`, under row locks. Tests cover selected interleavings; the TLA+ model checks every reachable interleaving in its stated bound, including lock ordering and deadlocks.

The model and check live in this repo, never in a cache or ignored folder:

- Model: `.agents/skills/verify-placement/model/PlacementConcurrency.tla`
- Config: `.agents/skills/verify-placement/model/PlacementConcurrency.cfg`
- View for `statechart`: `.agents/skills/verify-placement/model/PlacementConcurrency.view.mjs`
- Coverage record: `.agents/skills/verify-placement/model/sync-commit.txt`, `.agents/skills/verify-placement/model/covered-files.txt`
- Check command: `.agents/skills/verify-placement/scripts/check`

## What is verified

These are checked after every step of the model:

- **I1:** For every column, `cardCount <= wipLimit`. Harm if broken: a full column accepts a card through the API, destroying the product's central guarantee.
- **I2:** In every column, custom `position` values are exactly `0..n-1`, with no gaps or duplicates. Harm if broken: cards are lost or reorder unpredictably when a column is re-indexed.
- **I3:** Every card belongs to exactly one column and stays on its own board; a move targeting another board's column is refused. Harm if broken: a card crosses boards or ends up in a column it does not belong to.
- **NoDeadlock:** No reachable state leaves every concurrent placement transaction blocked on row locks with no enabled step, in particular two crossing moves in opposite directions. Harm if broken: requests hang until timeout or return a 500 instead of a clean 409.

## When to use it

Run this check before declaring a change done when the change touches:

- `backend/src/main/java/com/example/kanban/placement/` (`PlacementService`, lock order, WIP checks, re-indexing, move/delete/limit logic);
- `backend/src/main/java/com/example/kanban/column/ColumnRepository.java` (`findByIdForUpdate`, `findByBoardIdForUpdate` ascending id order);
- `backend/src/main/java/com/example/kanban/card/CardRepository.java` (`findBoardIdByCardId`, `findByIdForUpdate`, count and ordered queries);
- `backend/src/main/java/com/example/kanban/card/Card.java` (`moveTo`, `reposition`) or `backend/src/main/java/com/example/kanban/column/BoardColumn.java` (`changeWipLimit`).

The check's drift guard fails first if any file in `model/covered-files.txt` differs from the sync commit in `model/sync-commit.txt`. That failure means "review the model against the code change", not necessarily a product bug.

## Run the check

From the repo root:

```bash
.agents/skills/verify-placement/scripts/check
```

What it does:

1. Compares every path in `model/covered-files.txt` with the sync commit in `model/sync-commit.txt` (including uncommitted and untracked files). Exit `3` means covered code changed and needs a model review.
2. Runs TLC (TLA+ tools `1.7.4`, TLC `2.19`) on `model/PlacementConcurrency.tla` with `model/PlacementConcurrency.cfg`, one worker, deadlock checking on, in a temporary metadata directory outside the repo. Exit `0` means the bounded check passed; any TLC violation exits non-zero.
3. Tool lookup order: `TLA_TOOLS_JAR`, an active `tla2tools.jar` on `PATH`, or the mise install `http:tla2tools@1.7.4`. If missing, install that exact version or set `TLA_TOOLS_JAR` to the `1.7.4` jar.

The passing run reaches 31,257 distinct states in about 2 seconds. It is cheap enough to run on every relevant change.

**Read every result with the `statechart` skill.** Invoke `statechart` by name and follow its current instructions. For TLA+ it reports each invariant or deadlock violation as its shortest path in plain words, and when the check passes it can draw how the system moves between states. Its commands, options and output paths change between releases and machines, so this skill intentionally does not embed them. Point `statechart` at the model, config and view files above; do not add its generated charts to the repo.

## Read a failure

- **Drift guard exit `3`:** open the changed files against `model/PlacementConcurrency.tla`. If the protocol changed, update the model to match the new code, rerun the check, read the result with `statechart`, and only then move `model/sync-commit.txt` (and the coverage record in this file) to the new commit. Never move the sync commit without confirming the model still describes the code.
- **TLC invariant or deadlock failure:** read the shortest path with `statechart` and translate each step into the service action and lock it represents. Decide whether the model or the code is wrong:
  - If the code changed and the model no longer matches it, update the model first, then rerun.
  - If the model faithfully mirrors the code and a property breaks, that is a real finding. Report it with the shortest path in code terms, do not weaken the property or the model to make it pass, and do not change product code unless the user asks.
- **Modeling error:** fix the model only where it diverges from the covered code, rerun, and confirm the result with `statechart`.

## Coverage record and sync commit

- **Sync commit:** `987e232fdeb7b7775dffdbffd11c8e7bd24f7250` (also in `model/sync-commit.txt`). The model was last confirmed against the covered code at this commit.
- **Covered files:** listed in `model/covered-files.txt`: `backend/src/main/java/com/example/kanban/placement/`, `column/ColumnRepository.java`, `card/CardRepository.java`, `card/Card.java`, `column/BoardColumn.java`.
- **Modeled code:** `PlacementService.createCard`, `moveCard`, `reorderCard`, `resolveTargetIndex`, `removeFromColumn`, `insertIntoColumn`, `reindex`, `deleteCard`, `updateColumn`; `ColumnRepository.findByIdForUpdate` and `findByBoardIdForUpdate` (columns locked one by one in ascending id order); `CardRepository.findBoardIdByCardId`, `findByIdForUpdate`, `countByColumnId`, `findByColumnIdOrderByPosition`; `Card.moveTo`, `Card.reposition`, `BoardColumn.changeWipLimit`.
- **Action map:** `StartCreate`/`AcquireCreateColumn`/`CommitCreate` = `createCard`; `StartMove`/`AcquireBoardColumn`/`AcquireCard`/`CommitMove` = `moveCard` with `reorderCard`, `resolveTargetIndex`, `removeFromColumn`, `insertIntoColumn`, `reindex`; `StartDelete`/`AcquireBoardColumn`/`AcquireCard`/`AbortMissingCard`/`CommitDelete` = `deleteCard`; `StartUpdate`/`AcquireUpdateColumn`/`CommitUpdate` = `updateColumn`; `colLock` and `cardLock` = the pessimistic row locks.
- **Not modeled:** `PlacementService.createColumn`, `deleteColumn`, `deleteBoard`, `updateCard`; `BoardService.update` sort-mode changes; `BoardRepository` board locks; HTTP validation and error mapping; sorting view order; H2 lock timeout/retry behavior. If a change touches these lock interactions, extend the model or review the scope explicitly rather than assuming the check covers them.

## Bounds and assumptions

The pass covers the TLA+ model, not the whole Java/Spring/H2 system:

- At most two concurrent placement transactions per run, each process executing one transaction then stopping (`Done`). The model does not explore three or more simultaneous transactions or repeated transactions.
- One board with columns `1` and `2`; a second board with column `3` exists only as a cross-board move target. Cards are four slots, WIP limits and new limits are `1..2`, custom sort mode is fixed, and move indices range `0..2`.
- Each model transition is one indivisible service/repository step. Lock acquisition is modeled separately from the write so waiting on a lock is visible to TLC; rollback releases held locks.
- Deadlock freedom is absence of a reachable state where all modeled transactions are blocked with no enabled action. Starvation, fairness, lock wait timeouts and retries are not modeled.

## Update this verification

When an intended code change alters the protocol, update `model/PlacementConcurrency.tla` (and the config or view if needed) so it describes the new code, run `.agents/skills/verify-placement/scripts/check`, read the result with `statechart`, and confirm all four rules hold. Then update `model/covered-files.txt` if coverage changed, move `model/sync-commit.txt` to the new code commit, and update the sync commit and coverage record in this file. Move the sync commit forward only after confirming the model describes the code at that commit. For a change that bypassed this check, use `maintain-formal-verification-skill`.
