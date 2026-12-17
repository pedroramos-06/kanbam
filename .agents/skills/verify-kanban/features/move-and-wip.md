# Move cards and enforce WIP limits

Cards move between columns and reorder within a column by drag and drop with the mouse or the keyboard. Every move, and every card creation, is decided by the server: a full column refuses the change with `WIP_LIMIT_EXCEEDED` 409, the UI shows the server's message, the card stays or returns to its start, and the board re-syncs. A stale second tab is refused the same way.

## Sub-features

- `move-cross-column` drags a card to another column with the mouse, appends or inserts it, and persists after a reload.
- `move-reorder` reorders cards inside one column in `custom` mode, even when the column is full.
- `move-keyboard` lifts a card with `Space`, walks columns with arrow keys, and drops with `Space`.
- `move-refuse-full` refuses a drop into a full column with `Column '<name>' is full (count/limit).`, returns the card and re-syncs the board.
- `wip-create-refused` refuses `New card` in a full column with the same message, keeps the dialog and typed title, and re-syncs the board.
- `move-stale-tab` refuses a stale tab's drop into a slot another tab just filled and re-syncs that tab.

## How to get to it (user POV)

- Drag a card by its body with the mouse and drop it on a lane or between cards.
- Focus the card's grip button `Drag <title>`, press `Space` to lift, arrow keys to move, `Space` to drop or `Escape` to cancel.
- Use each column's `New card` button to create a card.
- Read the toast and the status announcement for the outcome; a refusal names the column and its limit.

## Driving it with verify-kanban

Preconditions:

- Kanban is launched and `verify-kanban doctor` passes.
- Browser is started with `verify-kanban browser start`.
- Start from a fresh launch, or read the board and column ids from `verify-kanban api GET /api/boards` and `GET /api/boards/<id>`. On a fresh launch the first board and its default columns have ids `1` (`Move verification`), columns `1` (`To Do`), `2` (`In Progress`, limit 3) and `3` (`Done`).
- Seed the board and cards through the API:

```bash
.agents/skills/verify-kanban/scripts/verify-kanban api POST /api/boards '{"name":"Move verification"}'
.agents/skills/verify-kanban/scripts/verify-kanban api POST /api/columns/1/cards '{"title":"Ship the release","priority":"medium"}'
.agents/skills/verify-kanban/scripts/verify-kanban api POST /api/columns/1/cards '{"title":"Write the changelog","priority":"medium"}'
.agents/skills/verify-kanban/scripts/verify-kanban api POST /api/columns/1/cards '{"title":"Review the diff","priority":"medium"}'
.agents/skills/verify-kanban/scripts/verify-kanban api POST /api/columns/2/cards '{"title":"One","priority":"medium"}'
.agents/skills/verify-kanban/scripts/verify-kanban api POST /api/columns/2/cards '{"title":"Two","priority":"medium"}'
.agents/skills/verify-kanban/scripts/verify-kanban api POST /api/columns/2/cards '{"title":"Three","priority":"medium"}'
.agents/skills/verify-kanban/scripts/verify-kanban api POST /api/columns/3/cards '{"title":"Restless","priority":"medium"}'
```

- Open the board in the browser: `verify-kanban browser goto /`, `verify-kanban browser click --role button --name "Move verification" --exact`, `verify-kanban browser wait --lane "In Progress" --text "Full" --exact`, `verify-kanban browser wait --lane "Done" --role article --name "Restless"`.

- **Refuse a drop into a full column.** Drag `Restless` from `Done` into the full `In Progress` lane. Run `verify-kanban browser drag --name "Restless" --into "In Progress"` and `verify-kanban browser wait --text "Column 'In Progress' is full (3/3)." --exact`. The toast names the column and limit; `verify-kanban browser wait --lane "Done" --role article --name "Restless"` passes, `verify-kanban browser count --lane "In Progress" --role article` prints `3`, and `verify-kanban api GET /api/boards/1` shows `In Progress` still `One`, `Two`, `Three` and `Done` still `Restless`.
- **Refuse create in a full column.** In the full `In Progress` lane choose `New card`, type a title and submit. Run `verify-kanban browser click --lane "In Progress" --role button --name "New card"`, `verify-kanban browser fill --label "Title" --value "Blocked"`, and `verify-kanban browser click --dialog "New card" --role button --name "Create card"`. The dialog stays open with `Column 'In Progress' is full (3/3).` (`verify-kanban browser wait --dialog "New card" --role alert`) and `verify-kanban browser value --label "Title"` prints `Blocked`; `verify-kanban api GET /api/boards/1` still has 3 cards in `In Progress`. Close the dialog with `verify-kanban browser click --dialog "New card" --role button --name "Cancel"`.
- **Free a slot and move.** Delete `Three` through the API (`verify-kanban api DELETE /api/cards/6`), reload the app and reopen the board (`verify-kanban browser reload`, `verify-kanban browser click --role button --name "Move verification" --exact`), and drag `Restless` into `In Progress`: `verify-kanban browser drag --name "Restless" --into "In Progress"` and `verify-kanban browser wait --lane "In Progress" --role article --name "Restless"`. `verify-kanban browser text --selector '[data-drag-announcement="outcome"]'` reads `Moved to In Progress, position 3 of 3.`; `verify-kanban api GET /api/boards/1` shows `In Progress` titles `One`, `Two`, `Restless` with positions `0`, `1`, `2`. Reload, reopen the board, and confirm `Restless` is still in `In Progress` (`verify-kanban browser wait --lane "In Progress" --role article --name "Restless"`).
- **Keyboard move.** With a free slot in the target column (for example delete `Restless` with `verify-kanban api DELETE /api/cards/7` and reload/reopen), focus the grip and move `Ship the release` from `To Do` to `In Progress`: `verify-kanban browser focus --lane "To Do" --role button --name "Drag Ship the release"`, `verify-kanban browser press --key "Space"`, `verify-kanban browser press --key "ArrowRight"`, and `verify-kanban browser press --key "Space"`. The polite announcement contains `Ship the release` and then `In Progress`, and the outcome reads `Moved to In Progress, position 3 of 3.` (or the current position/count); `verify-kanban browser wait --lane "In Progress" --role article --name "Ship the release"` passes and the API agrees.
- **Stale two-tab drop.** On a board with `In Progress` holding 2 cards and `Done` holding `Late arrival`, open the board in tab 0 and a second tab with `verify-kanban browser open-tab /` (active tab 1), click the board in tab 1, switch back with `verify-kanban browser tab-select --index 0`, create the third card in `In Progress` through the UI (`New card`, title `Three`, `Create card`), then switch to tab 1 (`verify-kanban browser tab-select --index 1`) and drag `Late arrival` into `In Progress`. Tab 1 still shows 2 cards before the drop, then shows `Column 'In Progress' is full (3/3).`, returns `Late arrival` to `Done`, and re-syncs to 3 cards in `In Progress` including `Three` and the `Full` label. The API shows `One`, `Two`, `Three` in `In Progress`.
- **Proof.** Capture the refusal state immediately after the toast appears: `verify-kanban browser aria --path artifacts/move-and-wip/rejection.aria.txt`, `verify-kanban browser screenshot --path artifacts/move-and-wip/rejection.png`, and `verify-kanban api GET /api/boards/1 > artifacts/move-and-wip/rejection-api.json`. After the accepted move and reload, capture `verify-kanban browser screenshot --path artifacts/move-and-wip/moved.png` and `verify-kanban api GET /api/boards/1 > artifacts/move-and-wip/moved-api.json`. The rejection artifacts show the server message, `Restless` still in `Done`, and `In Progress` at 3 cards; the moved artifacts show `Restless` in `In Progress` with positions `0,1,2`.

## Gotchas

- The toast for a refusal is transient; capture the screenshot and ARIA snapshot immediately after the message appears.
- A refused drop leaves the card where it started and the board re-fetches from the server; do not assert an optimistic order.
- Dragging uses an 8px pointer activation threshold and the helper drops in the lower half of the lane, which appends to the end of the target column.
- Reloading loses the selected board because there is no router; reopen the board by clicking its name.
- The default `In Progress` limit is 3; adding three cards makes it full. Freeing a slot requires deleting a card (always allowed) or raising the limit.
- In `custom` mode a same-column reorder is allowed even in a full column; in `date` or `priority` mode it is blocked by the UI and the server returns `REORDER_NOT_ALLOWED_WHILE_SORTED` for direct calls.
- The keyboard activator is the grip button `Drag <title>`, not the card body. The first `Space` lifts, arrow keys walk targets, the second `Space` drops.
- The two tabs must share one browser context so tab 1's view is genuinely stale; use `open-tab` rather than a second browser instance.
