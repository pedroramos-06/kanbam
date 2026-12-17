# Manage columns and WIP limits

Columns belong to a board, appear in creation order, and each carries a hard WIP limit from 1 to 99. A column header shows its fill as `count/limit` and marks a full column with the text `Full` plus an icon, never color alone. Renaming or changing a limit is refused if the new limit is below the current card count.

## Sub-features

- `columns-create` creates a column with a name and a whole-number WIP limit 1–99.
- `columns-indicator` shows `count/limit` in every column header and `Full` with an icon at the limit.
- `columns-edit` renames a column and changes its limit; a limit equal to the count or higher is accepted.
- `columns-limit-refused` refuses a limit below the current card count with `LIMIT_BELOW_CARD_COUNT` 409 and keeps the old limit.
- `columns-delete` deletes a column after a confirmation that states how many cards will be deleted; cards cascade.

## How to get to it (user POV)

- In the board view choose `New column` at the end of the board region to open the `New column` dialog.
- In a column header choose the pencil button `Edit column` to open the `Edit column` dialog.
- In a column header choose the trash button `Delete column` to open the `Delete column?` alert dialog.
- Read the fill in each column header; `Full` appears beside the count when `count == wipLimit`.

## Driving it with verify-kanban

Preconditions:

- Kanban is launched and `verify-kanban doctor` passes.
- Browser is started with `verify-kanban browser start`.
- Create a board named `Column verification` with `verify-kanban api POST /api/boards '{"name":"Column verification"}'`, then run `verify-kanban browser goto /`, `verify-kanban browser click --role button --name "Column verification" --exact`, and `verify-kanban browser wait --role heading --name "To Do"`.

- **Create column.** Choose `New column` and fill the dialog. Run `verify-kanban browser click --role button --name "New column"`, `verify-kanban browser wait --role heading --name "New column"`, `verify-kanban browser fill --label "Name" --value "Review"`, `verify-kanban browser fill --label "WIP limit" --value "2"`, and `verify-kanban browser click --dialog "New column" --role button --name "Create column"`. The `Review` heading appears and its header reads `0/2` (`verify-kanban browser wait --lane "Review" --text "0/2" --exact`). `verify-kanban api GET /api/boards/<id>` shows `Review` with `wipLimit` 2.
- **Fill to limit.** Add two cards to `Review` through its `New card` button: run `verify-kanban browser click --lane "Review" --role button --name "New card"`, `verify-kanban browser fill --label "Title" --value "First"`, `verify-kanban browser click --dialog "New card" --role button --name "Create card"`, `verify-kanban browser wait --lane "Review" --role article --name "First"`; repeat with `Second`. The header reads `2/2` and `verify-kanban browser wait --lane "Review" --text "Full" --exact` passes; `verify-kanban browser count --lane "Review" --role article` prints `2`.
- **Refuse a limit below the count.** Choose `Edit column` in `Review`, set `WIP limit` to `1`, and save. Run `verify-kanban browser click --lane "Review" --role button --name "Edit column"`, `verify-kanban browser fill --label "WIP limit" --value "1"`, and `verify-kanban browser click --dialog "Edit column" --role button --name "Save changes"`. The dialog stays open and shows `Column 'Review' holds 2 cards; the WIP limit cannot be lower than 2.` (`verify-kanban browser wait --dialog "Edit column" --role alert`); `verify-kanban api GET /api/boards/<id>` still shows `wipLimit` 2.
- **Accept a limit equal to the count.** In the same dialog set `WIP limit` to `2` and save: `verify-kanban browser fill --label "WIP limit" --value "2"`, `verify-kanban browser click --dialog "Edit column" --role button --name "Save changes"`, `verify-kanban browser wait-gone --role heading --name "Edit column"`. The header still reads `2/2` and the API still shows `wipLimit` 2.
- **Rename and raise the limit.** Open `Edit column` again, set `Name` to `Reviewing` and `WIP limit` to `3`, save with `verify-kanban browser click --dialog "Edit column" --role button --name "Save changes"`, and wait for `verify-kanban browser wait --role heading --name "Reviewing"`. The header reads `2/3`, no `Full` label remains, and the API shows `name` `Reviewing`, `wipLimit` 3.
- **Delete column.** Choose `Delete column` in `Reviewing`. Run `verify-kanban browser click --lane "Reviewing" --role button --name "Delete column"`, `verify-kanban browser wait --role alertdialog --name "Delete column?"` (the description says `2 cards`), and `verify-kanban browser click --dialog "Delete column?" --role button --name "Delete column"`. The lane disappears (`verify-kanban browser wait-gone --role heading --name "Reviewing"`), and the API board no longer has the column or its cards.
- **Proof.** At the full-column state before editing, capture `verify-kanban browser aria --path artifacts/columns-and-wip/full.aria.txt`, `verify-kanban browser screenshot --path artifacts/columns-and-wip/full.png`, and `verify-kanban api GET /api/boards/<id> > artifacts/columns-and-wip/board-api.json`. Capture the refusal message with `verify-kanban browser text --dialog "Edit column" --role alert > artifacts/columns-and-wip/limit-refused.txt`. The artifacts show `Review` at `2/2`, `Full`, and the server's refusal message naming the column and count.

## Gotchas

- The limit is always required and must be a whole number 1–99; there is no unlimited column. The form rejects values outside 1–99 before calling the server.
- A new limit equal to the count is allowed and leaves the column full; only a limit below the count returns `LIMIT_BELOW_CARD_COUNT` 409.
- `Full` is a text label plus an icon beside the count, not a color-only state. Check the visible text and the ARIA snapshot, not just the meter color.
- The visible header readout is `count/limit`; the screen-reader text is `count of limit cards`.
- `Delete column` and `Delete column?` contain buttons with the same accessible name `Delete column`; scope the confirmation with `--dialog "Delete column?"`.
- Deleting a column cascades to its cards. If you need the cards for another check, verify them before confirming deletion.
- Columns are shown in creation order; there is no column reordering in V1.
