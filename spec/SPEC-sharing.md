# Spec Delta: Board Sharing and Roles — V2

Status: proposed
Module id: `sharing`
Depends on: `identity` (`spec/SPEC-identity.md`)
Inherits: everything from `SPEC.md` unless changed below.

## Objective

Let a board's creator (owner) share the board with other registered users chosen from the full user list. Shared users see the board on their main page and can work on its cards, while ownership-only actions stay with the owner. All visibility and role rules are enforced by the server.

## Current Behavior

- Boards have no owner and no members; every request sees every board.
- Any caller can rename/delete boards, manage columns/limits and work with cards.

## New Behavior

### Domain model and persistence

New migration `V4__board_sharing.sql` (fresh DB; V1/V2/V3 migrations are not edited):

- Adds `boards.owner_id BIGINT NOT NULL` referencing `users(id)`.
- Creates `board_members (board_id, user_id, role)` with `role IN ('owner', 'member')`, primary key `(board_id, user_id)`, FKs to `boards(id)` and `users(id)` with `ON DELETE CASCADE`.
- Every board has exactly one `owner` membership row created in the same transaction as the board and its default columns. Additional rows are `member` memberships. The owner is always also listed as a member in API responses.
- Removing a member deletes their `board_members` row; the owner's row cannot be removed. There is no ownership transfer.
- Board deletion cascades memberships (and existing cards/columns behavior is unchanged).

The V1/V2 migrations stay untouched. Because the V2 intent approved a fresh database, no existing-board backfill is required; the migration is written for a clean schema and local `backend/data/` can be deleted before running.

### Role rules

| Action | Owner | Member |
|---|---|---|
| See board on main page / `GET /boards/{id}` | yes | yes |
| Change board `sortMode` | yes | yes |
| Create/edit/delete/move/reorder cards | yes | yes |
| Assign/unassign cards (see `assignment`) | yes | yes |
| View member list (needed for assignee picker) | yes | yes |
| Rename board (`PATCH /boards/{id}` with `name`) | yes | no |
| Create/rename/delete columns, change WIP limit | yes | no |
| Add/remove members | yes | no |
| Delete board | yes | no |
| Leave board | no (owner cannot leave) | yes |

Authorization is enforced in the server service layer using `sharing`'s membership/role checks; controllers hold no rules and the front end only hides/disables controls. `placement/` remains the only place enforcing WIP and ordering, and authorization never relaxes it.

Error behavior for board-scoped resources:
- Unknown board/column/card/membership in the path → 404 `NOT_FOUND`.
- Authenticated user who is not a member of the board → 403 `FORBIDDEN`.
- Member attempting an owner-only action → 403 `FORBIDDEN`.
- Owner attempting to leave, or anyone attempting to remove the owner → 400 `VALIDATION_FAILED`.
- Adding the owner or an existing member → 409 `ALREADY_MEMBER`.
- Adding an unknown `userId` in the body → 400 `VALIDATION_FAILED`.

### API contract changes

Existing endpoints now require authentication and membership as described above. `GET /api/boards` returns only boards where the current user is owner or member, ordered as before (id order). `BoardSummary` and `BoardResponse` gain:

- `role`: `"owner"` or `"member"` (the current user's role on that board)
- `owner`: `UserSummary` (`{id, username, displayName, avatarUrl}`)

`PATCH /api/boards/{id}` accepts `name` (owner only) and `sortMode` (owner or member); a member sending only `sortMode` succeeds, a member sending `name` gets 403 `FORBIDDEN`. A request with both fields from a member is rejected with 403 and changes nothing.

New endpoints:

| Method | Path | Access | Body / result |
|---|---|---|---|
| GET | `/boards/{id}/members` | member or owner | → 200 list of `MemberResponse`, owner first then members ordered by display name then user id |
| POST | `/boards/{id}/members` | owner | `{userId}` → 201 `MemberResponse` |
| DELETE | `/boards/{id}/members/{userId}` | owner | → 204; removes that member and auto-unassigns their cards on this board |
| DELETE | `/boards/{id}/members/me` | member | → 204; member leaves the board and their cards on this board are auto-unassigned |

`MemberResponse`: `{ userId, username, displayName, avatarUrl, role }` with `role` `"owner"` or `"member"`.

`GET /api/users` from `identity` is the source for the owner's add-member picker (all registered users). The UI excludes users already on the board or the owner from selectable options, but the server enforces duplicates/unknowns regardless.

### Error codes added

| Code | HTTP | When |
|---|---|---|
| `FORBIDDEN` | 403 | Authenticated user lacks board membership or required role |
| `ALREADY_MEMBER` | 409 | Adding a user who is already the owner or a member |

### Front end

- Main board list shows both owned and shared boards, with a visible text badge/indicator when the user is a member rather than owner (not color-only), and the owner's name/avatar for shared boards.
- Board header shows the user's role and a Members control.
- Members dialog lists the owner and members with avatars/display names and roles; owner sees add-member picker (all users, excluding current members/owner) and remove buttons with confirmation (confirmation notes the member's card assignments on this board will be cleared); members see a Leave board button with confirmation; owner has no leave/remove-self control.
- Owner-only controls (board rename, board delete, column add/edit/delete, WIP limit edit) are hidden or disabled for members; sort selector, card actions and assignee picker remain available to members.
- Member removal/leave refreshes the board, member list and board list so assignments disappear and removed users lose access.
- Any 401/403 from the server is surfaced with the server's message; 403 after losing access navigates back to the board list/refetches.

### Inherited with deltas

- **Tech Stack:** no new dependencies beyond `identity`'s Spring Security.
- **Project Structure:** new `backend/src/main/java/com/example/kanban/sharing/` package for memberships, role checks and member endpoints; sharing/leave UI under `frontend/src/features/sharing/` or board feature components.
- **Commands:** unchanged.
- **Code Style:** unchanged.
- **Testing Strategy:** integration tests for visibility, every role rule, member add/remove/leave, duplicate/unknown/owner edge cases, 403/404 shapes, board creation owner row, cascade on board delete, and WIP invariants still holding after member operations; front-end component tests for role-based controls and member dialogs; Playwright covers owner shares board → member sees it → member works on cards → owner removes member → board disappears for them.

## Success Criteria

- **SHARE-1:** Creating a board makes the creator its owner; the owner is listed as a member with role `owner`.
- **SHARE-2:** `GET /api/boards` returns only boards the current user owns or is a member of, each with `role` and `owner`.
- **SHARE-3:** An authenticated non-member requesting a board, its columns, cards or members receives 403 `FORBIDDEN`; unknown resources return 404 `NOT_FOUND`.
- **SHARE-4:** The owner can add any registered user by `userId` from `GET /api/users`; the member then sees the board on their main page and can open it.
- **SHARE-5:** Adding the owner or an existing member returns 409 `ALREADY_MEMBER`; adding an unknown user returns 400 `VALIDATION_FAILED`.
- **SHARE-6:** Members can change `sortMode` and perform card create/edit/delete/move/reorder/assignment, and those requests succeed subject to the unchanged WIP rules.
- **SHARE-7:** Members cannot rename the board, create/rename/delete columns, change WIP limits, add/remove members, or delete the board; each attempt returns 403 `FORBIDDEN` and changes nothing.
- **SHARE-8:** The owner can do all owner-only actions, including renaming the board, managing columns/WIP limits and deleting the board.
- **SHARE-9:** The owner can remove a member; the member loses access (403 on next request, board gone from list) and their cards on that board become unassigned in the same transaction.
- **SHARE-10:** A member can leave a board; they lose access and their cards on that board become unassigned; the owner cannot leave (400 `VALIDATION_FAILED`) and cannot be removed.
- **SHARE-11:** Member list returns owner first then members, with user summary and role; members can view it for the assignee picker.
- **SHARE-12:** Board deletion still cascades columns/cards and also removes memberships.
- **SHARE-13:** All V1 WIP/sort invariants and tests still pass after adding auth and roles; WIP enforcement remains only in `placement/`.
- **SHARE-14:** The UI shows shared boards and role indicators, exposes member management/leave flows, and hides/disables owner-only controls for members while the server remains the authority.

## Boundaries

Only deltas from `SPEC.md`:

- **Always:** enforce membership and role checks on the server for every board/column/card/member endpoint; create owner membership in the board-creation transaction; keep `placement/` as the only WIP/ordering authority.
- **Ask first:** any change to the role matrix, ownership transfer, or adding a new member-management endpoint.
- **Never:** trust the front end for access control; allow a board without an owner; allow the owner to be removed or to leave; expose boards to non-members; edit applied Flyway migrations.

**Approved schema exception:** V2 adds a new migration that alters the existing `boards` table (adds `owner_id`) and creates `board_members`; the V2 intent explicitly approved a fresh database.

## Out of Scope

- Ownership transfer, co-owners, custom roles/permissions, per-column or per-card sharing.
- Invitations by email, invitation acceptance, notifications.
- Removing the last member/owner or deleting boards automatically when empty.
- User blocking, banning or audit logs.
