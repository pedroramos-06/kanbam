# Create and manage boards

The board list is the app's landing view. A user can create a board with the three default columns, open it, rename it, and delete it after a confirmation that states how many cards will be removed.

## Sub-features

- `boards-empty` shows `No boards yet.` when the instance has no boards.
- `boards-create` creates a board and its default columns `To Do` (limit 10), `In Progress` (limit 3) and `Done` (limit 10), in that order.
- `boards-open` opens a board from the list and returns to the list with the back button.
- `boards-rename` renames the open board and updates the list.
- `boards-delete` deletes the open board after confirmation, stating the card count, and returns to the board list.

## How to get to it (user POV)

- Open `/`; the board list has a `Board name` field and a `Create board` button.
- Click a board's name in the list to open it.
- In the board header choose the pencil button `Rename board`, then `Save changes`.
- In the board header choose the trash button `Delete board`, then confirm `Delete board` in the `Delete board?` alert dialog.
- Choose the back arrow `Back to boards` to return to the list.

## Driving it with verify-kanban

Preconditions:

- Kanban is launched and `verify-kanban doctor` passes.
- Browser is started with `verify-kanban browser start`.
- No board named `Board verification` exists (a fresh launch has an empty list).

- **Empty list.** Open the app. Run `verify-kanban browser goto /` and `verify-kanban browser wait --text "No boards yet." --exact`. The empty-state paragraph is visible under the `Boards` heading.
- **Create and open.** Enter a name and submit. Run `verify-kanban browser fill --label "Board name" --value "Board verification"`, `verify-kanban browser click --role button --name "Create board"`, `verify-kanban browser wait --role button --name "Board verification" --exact`, `verify-kanban browser click --role button --name "Board verification" --exact`, and `verify-kanban browser wait --role heading --name "To Do"`. The board view shows the `Board verification` heading and lanes `To Do`, `In Progress`, `Done`, each with `New card`.
- **Verify default columns.** Read the board from the server using the id printed by `verify-kanban api GET /api/boards`. Run `verify-kanban api GET /api/boards/<id>`. The JSON has columns `To Do` with `wipLimit` 10, `In Progress` with `wipLimit` 3, `Done` with `wipLimit` 10, in that order, and `sortMode` `custom`.
- **Rename.** Choose `Rename board`, change the name and save. Run `verify-kanban browser click --role button --name "Rename board"`, `verify-kanban browser fill --label "Board name" --value "Board verification renamed"`, `verify-kanban browser click --dialog "Rename board" --role button --name "Save changes"`, and `verify-kanban browser wait --role heading --name "Board verification renamed"`. The header updates and `verify-kanban browser click --role button --name "Back to boards"` then `verify-kanban browser wait --role button --name "Board verification renamed" --exact` shows the new name in the list.
- **Delete.** Open the board and choose `Delete board`. Run `verify-kanban browser click --role button --name "Board verification renamed" --exact`, `verify-kanban browser click --role button --name "Delete board"`, and `verify-kanban browser wait --role alertdialog --name "Delete board?"`. The dialog description names the board and `no cards`. Confirm with `verify-kanban browser click --dialog "Delete board?" --role button --name "Delete board"`. The app returns to the list and `verify-kanban browser wait-gone --role button --name "Board verification renamed" --exact` passes; `verify-kanban api GET /api/boards` no longer lists it.
- **Proof.** After creating and opening the board (before renaming or deleting), capture `verify-kanban browser aria --path artifacts/boards/created.aria.txt`, `verify-kanban browser screenshot --path artifacts/boards/created.png`, and `verify-kanban api GET /api/boards/<id> > artifacts/boards/board-api.json`. The artifacts show `Kanban`, `Board verification`, the three default lanes and their limits; the API command reports `HTTP 200`.

## Gotchas

- There is no front-end router. Reloading or returning to `/` lands on the board list; reopen the board by clicking its name.
- The board list shows only names, so the delete confirmation with card count is only available inside the board view.
- Board names are trimmed and must be 1–60 characters; the server rejects a blank name with `VALIDATION_FAILED` 400.
- Deleting a board cascades to its columns and cards; never delete a board that holds fixtures another recipe still needs.
- In the `Delete board?` dialog there are two buttons named `Delete board` (the header action and the confirm action). Scope the confirmation with `--dialog "Delete board?"`.
- The empty-state text `No boards yet.` only appears on a fresh instance with no boards; other boards from an earlier recipe mean you should assert the specific board name instead.
