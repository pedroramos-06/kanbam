# Create, edit, and delete cards

Cards live in a column and carry a title, optional description, optional due date and a priority. The card face shows the priority as a colored dot plus the priority word, and an overdue due date as `Overdue` plus the date and an icon. Cards can be created, edited and deleted from their column; deleting asks for confirmation.

## Sub-features

- `cards-create` creates a card from a column's `New card` dialog; priority defaults to `medium` and a new card appends at the bottom of the column.
- `cards-edit` edits title, description, due date and priority from the `Edit card` dialog and persists the changes.
- `cards-delete` deletes a card after the `Delete card?` confirmation.
- `cards-priority` shows the priority as a colored badge that also carries the priority word.
- `cards-overdue` marks a due date before today as `Overdue` with text and an icon, not color alone.

## How to get to it (user POV)

- In a column header choose `New card` to open the `New card` dialog.
- On a card choose the `Edit <title>` button to open the `Edit card` dialog.
- On a card choose the `Delete <title>` button to open the `Delete card?` alert dialog.
- Read the priority badge and due-date line on the card face.

## Driving it with verify-kanban

Preconditions:

- Kanban is launched and `verify-kanban doctor` passes.
- Browser is started with `verify-kanban browser start`.
- Create a board named `Card verification` with `verify-kanban api POST /api/boards '{"name":"Card verification"}'`, then run `verify-kanban browser goto /`, `verify-kanban browser click --role button --name "Card verification" --exact`, and `verify-kanban browser wait --role heading --name "To Do"`.

- **Create a card.** Choose `New card` in `To Do` and fill the dialog. Run `verify-kanban browser click --lane "To Do" --role button --name "New card"`, `verify-kanban browser wait --role heading --name "New card"`, `verify-kanban browser fill --label "Title" --value "Write the changelog"`, `verify-kanban browser fill --label "Description" --value "Cover the WIP rule"`, `verify-kanban browser fill --label "Due date" --value "2020-01-01"`, `verify-kanban browser click --dialog "New card" --role combobox --name "Priority"`, `verify-kanban browser click --role option --name "urgent"`, and `verify-kanban browser click --dialog "New card" --role button --name "Create card"`. The card appears in `To Do` (`verify-kanban browser wait --lane "To Do" --role article --name "Write the changelog"`).
- **Check priority and overdue marks.** Read the card face. Run `verify-kanban browser wait --card "Write the changelog" --text "urgent" --exact` and `verify-kanban browser wait --card "Write the changelog" --text "Overdue ·"`. The priority word `urgent` is visible beside its dot, and the due line says `Overdue · Jan 1` with the overdue icon.
- **Confirm stored fields.** Read the board using the id from `verify-kanban api GET /api/boards`. Run `verify-kanban api GET /api/boards/<id>`. The card has title `Write the changelog`, description `Cover the WIP rule`, `dueDate` `2020-01-01`, `priority` `urgent`, and `position` 0 in `To Do`.
- **Edit a card.** Choose `Edit Write the changelog` and save new values. Run `verify-kanban browser click --card "Write the changelog" --role button --name "Edit Write the changelog"`, `verify-kanban browser wait --role heading --name "Edit card"`, `verify-kanban browser fill --label "Title" --value "Write release notes"`, `verify-kanban browser fill --label "Description" --value "Cover the WIP rule and sorting"`, `verify-kanban browser fill --label "Due date" --value ""`, `verify-kanban browser click --dialog "Edit card" --role combobox --name "Priority"`, `verify-kanban browser click --role option --name "high"`, and `verify-kanban browser click --dialog "Edit card" --role button --name "Save changes"`. The card is renamed (`verify-kanban browser wait --card "Write release notes"`) and the API shows `dueDate` null, `priority` `high`, and the same column and `position` 0.
- **Delete a card.** Choose `Delete Write release notes` and confirm. Run `verify-kanban browser click --card "Write release notes" --role button --name "Delete Write release notes"`, `verify-kanban browser wait --role alertdialog --name "Delete card?"`, and `verify-kanban browser click --dialog "Delete card?" --role button --name "Delete card"`. The card disappears (`verify-kanban browser wait-gone --role article --name "Write release notes"`) and the API column has no cards.
- **Proof.** After creating the first card and before editing it, capture `verify-kanban browser aria --path artifacts/cards/created.aria.txt`, `verify-kanban browser screenshot --path artifacts/cards/created.png`, and `verify-kanban api GET /api/boards/<id> > artifacts/cards/card-api.json`. The artifacts show `Kanban`, the card title, `urgent`, `Overdue`, and the stored fields.

## Gotchas

- Priority is required by the API and defaults to `medium` in the UI; values are lowercase `low`, `medium`, `high`, `urgent`.
- A card is overdue only when its due date is before today's local date; it is not overdue on its due day. Use a clearly past date such as `2020-01-01` for the overdue check.
- The displayed due date is formatted like `Jan 1`; assert the rendered label or the API's `yyyy-MM-dd` value, not the raw input.
- Editing a card never changes its column or position; moves use drag and drop or `POST /api/cards/{id}/move`.
- Titles are trimmed and limited to 1–120 characters; descriptions are optional up to 2000 characters. The server validates and returns `VALIDATION_FAILED` 400 for invalid input.
- The card actions `Edit <title>` and `Delete <title>` are scoped by accessible name; scope to the card with `--card "<title>"` when a board has several cards.
- Deleting a card is always allowed and frees a WIP slot; the confirmation dialog uses `Delete card` as the confirm label.
