# Capability Map: Users and Sharing — V2

Status: proposed

| Module id | Responsibility | Depends on |
|---|---|---|
| identity | Accounts, signup/login/logout, session cookie, profile (display name, avatar default/upload) | — |
| sharing | Board ownership and membership, owner/member roles, add/remove/leave, board visibility, authorization | identity |
| assignment | Optional single assignee per card, restricted to board members; auto-unassign on member removal | identity, sharing |

Build order: identity → sharing → assignment

## Boundaries between modules

- `identity` owns users, credentials, sessions and profiles. It exposes the authenticated user and public user summaries (id, username, display name, avatar) to the other modules. It knows nothing about boards.
- `sharing` owns `board_members` and board role checks. It depends on `identity` for the acting user and user summaries. It provides the membership/role checks that board, column, card and assignment operations use. Owner-only: board rename, member management, column create/rename/delete, WIP limit changes, board delete. Members: card create/edit/delete/move, assignment, and changing the board sort mode.
- `assignment` owns the card-to-assignee relation. It depends on `sharing` to require the assignee to be a current member of the card's board, and on `identity` for user summaries. Removing a member clears that user's assignments on the board's cards.
- `placement/` remains the only place that enforces WIP and ordering; authorization never bypasses or relaxes it.
- Existing V1 boards are not migrated: fresh database, every board has an owner from creation.
