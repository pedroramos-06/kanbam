# Traceability: V1 Success Criteria → tests

Source: `SPEC.md` (Success Criteria). Every ID below maps to at least one named test in the
repository. Test names are the exact `@Test` method names (back end) or `it`/`test` titles
(front end, end to end).

Verified on 2026-12-12 against the working tree at the end of Task 33. Command results are in
[Verification run](#verification-run).

## WIP rule (server)

| ID | Criterion | Named test(s) |
|---|---|---|
| WIP-1 | Create into a full column → 409 `WIP_LIMIT_EXCEEDED`, no card created | `CardCreateApiTest.creatingIntoAFullColumnIsRefusedAndCreatesNothing` |
| WIP-2 | Move into a full column → 409, card and positions unchanged | `CardMoveApiTest.movingIntoAFullColumnIsRefusedAndChangesNothing`; `SortedMoveApiTest.aCrossColumnMoveIntoAFullTargetInASortedModeIsRefused` |
| WIP-3 | Lowering a limit below the count → 409 `LIMIT_BELOW_CARD_COUNT`, old limit kept | `ColumnPatchApiTest.loweringTheLimitBelowTheCardCountIsRefusedAndKeepsTheOldLimit` |
| WIP-4 | One free slot → create/move succeeds; limit equal to count succeeds | `CardCreateApiTest.creatingIntoAColumnWithOneFreeSlotSucceeds`; `CardMoveApiTest.moveIntoAColumnWithRoomInsertsAtTargetIndexAndReindexesBothColumns`; `ColumnPatchApiTest.settingTheLimitEqualToTheCardCountSucceeds` |
| WIP-5 | Reorder inside a full column succeeds in `custom` mode | `CardReorderApiTest.reorderingInAFullColumnSucceedsAndReindexes` |
| WIP-6 | Rules hold for direct API calls and for a stale second tab | `CardCreateApiTest.creatingIntoAFullColumnIsRefusedAndCreatesNothing` (direct call); `useMoveCard.test.tsx` — "shows the stale-tab NOT_FOUND message and re-syncs"; `two-tab.spec.ts` — "a stale tab that drops into a slot another tab filled is refused and re-synced" |
| WIP-7 | One free slot, N competing requests → exactly one succeeds | `CreateVsCreateStressTest.oneFreeSlotAndManyCompetingCreatesProduceExactlyOneCard`; `MoveVsMoveStressTest.manyCardsCompeteForTheLastSlotInTheTargetColumn`; `CreateVsMoveStressTest.competingCreatesAndMovesFillOnlyOneSlot`; `LimitVsCreateStressTest.oneLoweringAndManyCompetingCreatesProduceExactlyOneWinner` |
| WIP-8 | No endpoint accepts a parameter that bypasses the limit | `CardCreateApiTest.extraBodyPropertiesAreIgnoredAndCannotBypassTheLimit`; `CardMoveApiTest.extraBodyPropertiesAreIgnoredAndCannotBypassTheLimit`; `ColumnCreateDeleteApiTest.extraBodyPropertiesAreIgnoredAndCannotBypassTheLimitRules`; `ColumnPatchApiTest.aForceFlagCannotBypassTheLimitCheck`; `CardEditDeleteApiTest.editIgnoresColumnAndPositionInTheBody` |
| WIP-9 | I1 and I2 hold after every operation | `InvariantAssertionsTest.passesOnValidData`; `InvariantAssertionsTest.throwsWhenAColumnHoldsMoreCardsThanItsLimit`; `InvariantAssertionsTest.throwsOnAPositionGap`; `InvariantAssertionsTest.throwsOnADuplicatePosition`; the helper is called after every integration and `stress` scenario |

**WIP-8 audit.** The controllers declare no `@RequestParam` or `@ModelAttribute`; every request
body is a typed record (`CreateBoardRequest`, `UpdateBoardRequest`, `CreateColumnRequest`,
`UpdateColumnRequest`, `CreateCardRequest`, `MoveCardRequest`, `UpdateCardRequest`) with no
`force`, `override` or bypass field. A search of `backend/src/main/java` for `force`, `override`
and `bypass` returns nothing. Unknown JSON properties are ignored (Jackson's default) and the
tests above prove the limit still holds with them present.

## Sorting

| ID | Criterion | Named test(s) |
|---|---|---|
| SORT-1 | `sortMode` stored per board, returned by `GET /boards/{id}`, default `custom` | `SortModeApiTest.patchStoresTheSortModeAndEveryReadReturnsIt`; `BoardRepositoryTest.theDatabaseDefaultsSortModeToCustom` |
| SORT-2 | `date`: due date ascending, no date last, ties by position | `CardViewOrderTest.dateOrdersByDueDateAscendingWithNoDateLast`; `CardViewOrderTest.dateBreaksTiesByCustomPosition`; `SortModeApiTest.dateModeOrdersByDueDateWithNoDateLastAndTiesByPosition` |
| SORT-3 | `priority`: urgent, high, medium, low, ties by position | `CardViewOrderTest.priorityOrdersUrgentHighMediumLow`; `CardViewOrderTest.priorityBreaksTiesByCustomPosition`; `SortModeApiTest.priorityModeOrdersUrgentToLowWithTiesByPosition` |
| SORT-4 | Switching modes never changes custom `position` | `SortModeApiTest.switchingModesRepeatedlyLeavesEveryCustomPositionUnchanged` |
| SORT-5 | Same-column reorder in a sorted mode → 409 `REORDER_NOT_ALLOWED_WHILE_SORTED` | `SortedMoveApiTest.aSameColumnReorderInASortedModeIsRefusedAndChangesNothing` |
| SORT-6 | Sorted cross-column move lands at the bottom; relative order kept in `custom` | `SortedMoveApiTest.aCrossColumnMoveInASortedModeLandsAtTheBottomAndIgnoresTargetIndex` |

## CRUD and persistence

| ID | Criterion | Named test(s) |
|---|---|---|
| CRUD-1 | Boards, columns and cards can be created, edited and deleted with validation and consistent errors | `BoardApiTest.createBoardTrimsTheNameAndCreatesTheThreeDefaultColumnsInOrder`; `BoardEditDeleteApiTest.renameTrimsTheNameAndReturnsTheUpdatedBoard`; `ColumnCreateDeleteApiTest.createTrimsTheNameAndAppendsTheColumnLastWithNoCards`; `ColumnPatchApiTest.renameAndLimitChangeReturnTheUpdatedColumn`; `CardCreateApiTest.createCardAppendsAtTheBottomAndStoresEveryField`; `CardEditDeleteApiTest.editReplacesEveryEditableFieldAndKeepsColumnAndPosition`; `GlobalExceptionHandlerTest.errorCodesCarryTheSpecHttpStatuses` |
| CRUD-2 | Delete leaves positions contiguous and removes dependent data | `CardEditDeleteApiTest.deleteRemovesTheCardAndLeavesContiguousPositions`; `ColumnCreateDeleteApiTest.deleteRemovesTheColumnAndItsCards`; `BoardEditDeleteApiTest.deleteRemovesTheBoardItsColumnsAndItsCards`; `BoardRepositoryTest.deletingTheBoardRowCascadesToItsColumns`; `CardRepositoryTest.deletingTheColumnRowCascadesToItsCards` |
| CRUD-3 | New board gets `To Do` (10), `In Progress` (3), `Done` (10) in order | `BoardApiTest.createBoardTrimsTheNameAndCreatesTheThreeDefaultColumnsInOrder` |
| PERSIST-1 | Data survives a restart | `PersistenceTest.everythingSurvivesRestartingTheApplicationOnTheSameFileDatabase` |

## UI

| ID | Criterion | Named test(s) |
|---|---|---|
| UI-1 | Column header shows `count/limit` | `BoardView.test.tsx` — "shows each column fill as count/limit" |
| UI-2 | Full column marked with text or icon, not colour alone | `BoardView.test.tsx` — "marks a column at its limit as full with text and an accessible icon" |
| UI-3 | Refused drop shows the message, card returns, board re-syncs | `useMoveCard.test.tsx` — "shows the WIP message and re-syncs when the target column is full"; `main-flow.spec.ts` — "dropping into a full column shows the limit and the card returns to its start" |
| UI-4 | Priority badge with colour and text label | `Card.test.tsx` — "renders the %s priority as a badge with its own dot colour" (`it.each` over all four); `priority.test.ts` — "gives every priority its own background token" |
| UI-5 | Overdue highlight is not colour-only | `Card.test.tsx` — "marks a card due yesterday as overdue with text, not colour alone"; `Card.test.tsx` — "does not mark a card due today as overdue"; `overdue.test.ts` — "is not overdue on the due day" |
| UI-6 | Sort selector saves the mode; sorted modes block within-column reorder and allow cross-column drops | `SortSelector.test.tsx` — "offers custom, date and priority with the stored mode selected"; `SortSelector.test.tsx` — "saves the chosen mode through the API and reflects the server response"; `dropTarget.test.ts` — "blocks a within-column reorder in date mode"; `dropTarget.test.ts` — "still plans a cross-column move in date mode at the bottom"; `sorted.spec.ts` — "in priority mode a within-column drag is a no-op and a cross-column drag lands at the bottom" |
| UI-7 | Cards drag with mouse and keyboard | `BoardView.test.tsx` — "offers a keyboard-reachable drag handle and instructions for every card"; `keyboard.spec.ts` — "a card moves to another column with the keyboard only"; `main-flow.spec.ts` — "a card dragged to another column stays there after a reload" |
| UI-8 | Create, edit and delete for boards, columns and cards; confirmation before deletes that remove cards | `BoardList.test.tsx` — "creates a board with the trimmed name and shows it in the list"; `BoardHeader.test.tsx` — "asks for confirmation before deleting, stating the total card count"; `ColumnFormDialog.test.tsx` — "creates a column with the name and integer limit from the form"; `Column.test.tsx` — "states how many cards a column delete will remove"; `CardFormDialog.test.tsx` — "creates a card with the form values and closes on success"; `Card.test.tsx` — "asks for confirmation before deleting a card" |

## Quality

| ID | Criterion | Evidence |
|---|---|---|
| Q-1 | Back-end tests, front-end tests, lint, typecheck and build pass with no skipped tests | `./mvnw verify` and `npm run typecheck` / `npm run lint` / `npm test` / `npm run build` all green; a repository search finds no `@Disabled`, `.skip` or `.todo`; results below |
| Q-2 | Runs with the documented commands only; server reachable only from localhost | `README.md` repeats the `SPEC.md` commands; `backend/src/main/resources/application.yml` sets `server.address: 127.0.0.1`; `ss -ltn` shows `127.0.0.1:8080`, not `0.0.0.0`; `smoke.spec.ts` and `main-flow.spec.ts` exercise the documented dev flow |

## Verification run

Recorded on 2026-12-12 from a clean working tree (`git status --porcelain` empty before the docs
were added).

| Check | Command | Result |
|---|---|---|
| Back-end full suite (incl. `stress`) | `./mvnw clean verify` (from `backend/`) | **BUILD SUCCESS** — 188 tests, 0 failures, 0 errors, 0 skipped (13 `stress` tests) |
| Front-end install | `npm ci` (from `frontend/`) | 324 packages, 0 vulnerabilities |
| Types | `npm run typecheck` | pass |
| Lint | `npm run lint` | pass |
| Unit/component tests | `npm test` | 27 files, **255 tests passed** |
| Coverage | `npm test -- --coverage` | 98.64% lines (656/665), at the 98.64% ratchet; stable under a 6-core synthetic load |
| Production build | `npm run build` | built in 840 ms; 539.60 kB chunk warning (the declined P3 #6, not a failure) |
| End-to-end | `npm run test:e2e -- --config playwright.task33.config.ts` | **9 passed** (29.7 s) |
| No skipped tests | `grep -rnE "@Disabled\|\.skip\(\|\.todo\(" backend frontend --include=*.java --include=*.ts --include=*.tsx --exclude-dir=node_modules` | no matches in source |
| Localhost bind | `ss -ltn` | back end on `127.0.0.1:8080` only (no `0.0.0.0`); Vite on `localhost:5173` |

The E2E run used the repo's suite unchanged, but pointed it at an isolated `e2e`-profile back end on
`127.0.0.1:18080` and a throwaway Vite config on `127.0.0.1:5174`, because a dev back end and Vite
from an earlier session were already using 8080/5173. The repo's `playwright.config.ts` was not
modified; on a free machine the documented `npm run test:e2e` uses 8080/5173 exactly as `README.md`
says.

### Finding fixed during the audit

A coverage run under CPU load exposed a focus race after a delete: `Card.tsx` and `BoardHeader.tsx`
scheduled the focus target in `requestAnimationFrame` before React had committed the re-render, so
the target could not exist yet and Radix's dialog cleanup left focus on `<body>`. Both now commit the
state change with `flushSync` before scheduling focus. The existing tests (`BoardView.test.tsx` —
"puts focus on the lane heading after a card is deleted"; `App.test.tsx` — "deletes the board from
its view and returns to the list without it") failed 2 of 6 loaded runs before the change and passed
2 of 2 loaded runs plus 4 idle runs after it. No test or assertion was weakened.

