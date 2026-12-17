# Sort cards

Each board has a sort selector with `Custom`, `Date` and `Priority` views. Sorting is only a view: it changes the order the server returns, never the stored custom `position`. In `Date` or `Priority` mode a within-column reorder is blocked by the UI (and refused by the server), while a cross-column move is still allowed and appends the card to the bottom of the target's custom order.

## Sub-features

- `sort-custom` shows cards in stored custom `position` order.
- `sort-date` orders cards by due date ascending, cards with no due date last, ties by custom position.
- `sort-priority` orders `urgent`, `high`, `medium`, `low`, ties by custom position.
- `sort-view-only` leaves every card's custom `position` unchanged across mode switches.
- `sort-block-reorder` blocks a within-column drag in a sorted mode with a message and sends no move request.
- `sort-cross-column` allows a cross-column drop in a sorted mode and lands the card at the bottom of the target's custom order.

## How to get to it (user POV)

- In the board header choose the `Sort cards` toggle group: `Custom`, `Date` or `Priority`.
- Drag a card within a lane or into another lane while a sorted mode is active.

## Driving it with verify-kanban

Preconditions:

- Kanban is launched and `verify-kanban doctor` passes.
- Browser is started with `verify-kanban browser start`.
- Start from a fresh launch, or read the board and column ids from `verify-kanban api GET /api/boards` and `GET /api/boards/<id>`. On a fresh launch the first board and its default columns have ids `1` (`Sort verification`), columns `1` (`To Do`), `2` (`In Progress`) and `3` (`Done`).
- Seed the board and cards through the API:

```bash
.agents/skills/verify-kanban/scripts/verify-kanban api POST /api/boards '{"name":"Sort verification"}'
.agents/skills/verify-kanban/scripts/verify-kanban api POST /api/columns/1/cards '{"title":"Urgent fix","dueDate":"2020-01-05","priority":"urgent"}'
.agents/skills/verify-kanban/scripts/verify-kanban api POST /api/columns/1/cards '{"title":"Later polish","priority":"low"}'
.agents/skills/verify-kanban/scripts/verify-kanban api POST /api/columns/1/cards '{"title":"Medium work","dueDate":"2020-01-02","priority":"medium"}'
.agents/skills/verify-kanban/scripts/verify-kanban api POST /api/columns/2/cards '{"title":"Busy one","priority":"urgent"}'
.agents/skills/verify-kanban/scripts/verify-kanban api POST /api/columns/2/cards '{"title":"Busy two","priority":"high"}'
```

- Open the board in the browser: `verify-kanban browser goto /`, `verify-kanban browser click --role button --name "Sort verification" --exact`, and `verify-kanban browser wait --lane "To Do" --role article --name "Urgent fix"`.

- **Custom order.** Read the lanes. `verify-kanban browser titles --lane "To Do"` prints `["Urgent fix","Later polish","Medium work"]`; `verify-kanban api GET /api/boards/1` shows `sortMode` `custom` with positions `0`, `1`, `2`.
- **Priority view.** Choose `Priority`. Run `verify-kanban browser click --role radio --name "Priority"` and `verify-kanban browser titles --lane "To Do"`. The order is `["Urgent fix","Medium work","Later polish"]` (urgent, medium, low); `verify-kanban browser titles --lane "In Progress"` prints `["Busy one","Busy two"]` (urgent before high). The API now reports `sortMode` `priority` while every card still carries its original `position`.
- **Blocked within-column reorder.** While `Priority` is active, drag the top card within its own lane. Run `verify-kanban browser drag --name "Urgent fix" --into "To Do"` and `verify-kanban browser wait --text "Reordering is unavailable while sorted by priority. Switch to Custom to reorder." --exact`. The titles stay `["Urgent fix","Medium work","Later polish"]` and `verify-kanban api GET /api/boards/1` is unchanged.
- **Date view.** Choose `Date`. Run `verify-kanban browser click --role radio --name "Date"` and `verify-kanban browser titles --lane "To Do"`. The order is `["Medium work","Urgent fix","Later polish"]` (due `2020-01-02`, then `2020-01-05`, then no due date last); the API still reports the same custom positions.
- **Cross-column move in a sorted view.** Switch back to `Priority` (`verify-kanban browser click --role radio --name "Priority"`), drag `Later polish` into `In Progress` (`verify-kanban browser drag --name "Later polish" --into "In Progress"`), and wait for `verify-kanban browser wait --lane "In Progress" --role article --name "Later polish"`. `verify-kanban browser text --selector '[data-drag-announcement="outcome"]'` reads `Moved to In Progress, position 3 of 3.`; `verify-kanban browser titles --lane "In Progress"` prints `["Busy one","Busy two","Later polish"]`. The API shows `In Progress` cards `Busy one` position 0, `Busy two` position 1, `Later polish` position 2, and `To Do` cards `Urgent fix` position 0, `Medium work` position 1.
- **Switch back to custom.** Choose `Custom` (`verify-kanban browser click --role radio --name "Custom"`) and read the lanes. `verify-kanban browser titles --lane "In Progress"` prints `["Busy one","Busy two","Later polish"]`, proving the cross-column move appended `Later polish` at the bottom of the target's custom order; `verify-kanban browser titles --lane "To Do"` prints `["Urgent fix","Medium work"]`.
- **Proof.** While the blocked-reorder message is visible in `Priority`, capture `verify-kanban browser screenshot --path artifacts/sorting/priority.png`, `verify-kanban browser aria --path artifacts/sorting/priority.aria.txt`, and `verify-kanban browser titles --lane "To Do" > artifacts/sorting/priority-titles.txt`. Capture the stored board after the cross-column move with `verify-kanban api GET /api/boards/1 > artifacts/sorting/board-api.json`. The artifacts show the `Priority` control, the sorted titles, and the custom positions that prove sorting never rewrote them.

## Gotchas

- Sorting is only a view. Always confirm custom `position` values through the API; switching modes must not change them.
- In `date` or `priority` mode a same-column drag is blocked in the browser with a toast and sends no move request; the server also refuses a direct same-column move with `REORDER_NOT_ALLOWED_WHILE_SORTED` 409.
- A cross-column drop in a sorted mode is still allowed and lands at the bottom of the target's custom order; any `targetIndex` sent with it is ignored.
- Date sort puts cards with no due date last and breaks ties by custom position; priority sort orders `urgent` > `high` > `medium` > `low` and breaks ties by custom position.
- The sort controls are radio buttons named `Custom`, `Date` and `Priority` inside the `Sort cards` group; the server stores the mode on the board.
- Reloading loses the selected board because there is no router; reopen it from the list.
