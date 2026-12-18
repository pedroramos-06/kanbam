# Spec Delta: Card Assignment — V2

Status: proposed
Module id: `assignment`
Depends on: `identity` (`spec/SPEC-identity.md`), `sharing` (`spec/SPEC-sharing.md`)
Inherits: everything from `SPEC.md` unless changed below.

## Objective

Let each card have one optional assignee, selected from the current members of that card's board, shown with the user's avatar and display name. Removing a member from a board automatically unassigns their cards on that board.

## Current Behavior

- Cards have title, description, due date, priority and custom position only.
- There are no users to assign and no assignment fields in the card API or UI.

## New Behavior

### Domain model and persistence

New migration `V5__card_assignment.sql` (fresh DB; applied migrations stay untouched):

- Adds `cards.assignee_id BIGINT NULL` referencing `users(id)` with `ON DELETE SET NULL`.
- `NULL` means unassigned; there is no separate assignment table and no multiple assignees.

**Invariant A1:** every non-null `assignee_id` points to a user who is currently the owner or a member of the card's board. It must hold after every committed operation, including member removal/leave and concurrent assignment/removal.

### Rules

- Assignment is changed only through the existing card create and card edit endpoints. There is no separate assignment endpoint.
- `CreateCardRequest` and `UpdateCardRequest` gain optional `assigneeId` (nullable integer). `PATCH /api/cards/{id}` continues to replace all editable fields, now five: `title`, `description`, `dueDate`, `priority`, `assigneeId`; `null` clears the assignee.
- Server validation on create and update: if `assigneeId` is non-null, the user must exist and be the owner or a member of the card's board (the board is derived from the card's column, or the target column on create). Unknown user or non-member → 400 `VALIDATION_FAILED`, card unchanged.
- The owner is eligible as an assignee (they are a board member). Any board member may assign/unassign cards; no extra role is required.
- Moving a card between columns of the same board, or reordering it, leaves `assigneeId` unchanged. Changing `assigneeId` never changes column, position, WIP count or sort order.
- Removing a member (owner removes them) or a member leaving (`sharing`) clears `assignee_id` on all cards of that board assigned to that user, in the same transaction as the membership removal. Other cards, positions, counts and limits are untouched. If the removal fails, no assignment is cleared.
- Board deletion cascades cards as before; no extra assignment cleanup is needed.
- WIP and ordering remain enforced only in `placement/`; assignment never relaxes or duplicates those rules.

### API contract changes

`CardResponse` (returned by card create/edit and embedded in `BoardResponse`) gains:

- `assignee`: `UserSummary | null` — `{id, username, displayName, avatarUrl}` or `null` when unassigned.

No new endpoints and no new error codes; assignment errors use 400 `VALIDATION_FAILED`. Existing unknown-body-property behavior still ignores fields outside the documented contract.

### Front end

- `CardFormDialog` includes an Assignee select listing `Unassigned` plus the current board members (owner and members) with their avatars/display names; selecting a user sends `assigneeId`, `Unassigned` sends `null`.
- A card with an assignee shows the assignee's avatar (or initials fallback) and display name as text; unassigned cards show no assignee. The mark is not color-only and has an accessible name.
- The board view loads current members for the picker; after member add/remove/leave, the board and member data refetch so removed members disappear from the picker and their former cards show unassigned.
- Assignment controls are available to both owner and members, consistent with the sharing role matrix.

### Inherited with deltas

- **Tech Stack:** no new dependencies beyond `identity`'s Spring Security.
- **Project Structure:** assignment validation/cleanup helpers live in the `assignment`/`card` service layer (e.g. `backend/src/main/java/com/example/kanban/assignment/` or card package), with the membership check delegated to `sharing`; UI changes in `frontend/src/features/card/` and `frontend/src/components/Card.tsx`.
- **Commands:** unchanged.
- **Code Style:** unchanged.
- **Testing Strategy:** back-end integration tests for create/update with assignee, owner/member eligibility, non-member/unknown rejection, move preserving assignee, member removal/leave auto-unassign, invariant A1 after every scenario and under concurrent removal/assignment, and WIP invariants still holding; front-end component tests for assignee picker and card display; Playwright covers assigning a member, seeing the avatar/name on the card, and owner removing the member → card becomes unassigned.

## Success Criteria

- **ASSIGN-1:** Creating a card with no `assigneeId` returns `assignee: null`; creating with a current board member (owner or member) succeeds and returns that user's `UserSummary`.
- **ASSIGN-2:** Editing a card sets, changes or clears (`assigneeId: null`) the assignee, with all other editable fields still replaced as in V1.
- **ASSIGN-3:** Assigning an unknown user or a registered non-member of the card's board returns 400 `VALIDATION_FAILED` and leaves the card unchanged.
- **ASSIGN-4:** Moving a card between columns or reordering it preserves its assignee; assignment changes never alter position, WIP count or sort order.
- **ASSIGN-5:** Removing a member or a member leaving clears that user's assignments on that board's cards in the same transaction; cards assigned to other members, and all positions/counts/limits, are unchanged.
- **ASSIGN-6:** Invariant A1 holds after every test scenario, including a concurrent member removal and card assignment: no committed state leaves a non-member assigned.
- **ASSIGN-7:** Card responses and full-board responses include `assignee` as `UserSummary` or `null`; no extra private user fields are exposed.
- **ASSIGN-8:** The card form lists only current board members plus `Unassigned`, and the card shows the assignee's avatar (or initials fallback) and display name as text; after member removal the picker and card update from the server.
- **ASSIGN-9:** All V1 WIP/sort tests, the shared invariant helper and `ArchitectureTest` still pass; `placement/` remains the only place enforcing WIP and ordering.

## Boundaries

Only deltas from `SPEC.md`:

- **Always:** validate assignee membership on the server in the card write transaction; keep invariant A1 true; auto-unassign on member removal in the same transaction; keep WIP/ordering authority in `placement/`.
- **Ask first:** any change to single-assignee semantics, adding a dedicated assignment endpoint, or exposing assignments outside board members.
- **Never:** allow assigning a non-member or unknown user; allow multiple assignees; let assignment bypass or duplicate placement rules; leave dangling assignments after member removal.

**Approved schema exception:** V2 adds a new migration that alters the existing `cards` table (adds `assignee_id`); the V2 intent explicitly approved a fresh database.

## Out of Scope

- Multiple assignees, assignment history, watchers/followers.
- Notifications, reminders or emails on assignment.
- Assignment by non-members, self-assignment rules, workload limits or per-assignee WIP.
- Filtering/searching cards by assignee (deferred V2 backlog item).
