# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

A single person, Pedro, running everything on his own machine with no login and no other accounts. The board is a working tool for his own tasks, used repeatedly in short sessions, not a demo he visits once. A secondary audience is a reviewer — a recruiter, a peer or another engineer — who clones the repo and judges the whole artefact: the running app and the code behind it.

## Product Purpose

A localhost Kanban board where every column has a hard WIP limit enforced by the server. It exists to be a genuinely usable tool and, at the same time, a finished piece of work worth showing: the rule has to hold, and the app has to be pleasant to use.

Success means both: the board is fast and clear enough to use for real work, and anyone who clones it can see the rule proven — through the UI, a second tab, a direct API call and two requests racing for the last slot.

## Positioning

The WIP limit is enforced by the server, with no override, force flag, soft mode or "over limit" state anywhere — in the API, the database or the UI. A neighbouring Kanban tool could copy the layout in a day; it could not truthfully claim the same guarantee, because that guarantee is a locking and transaction design, not a screen.

## Operating Context

- Runs on `127.0.0.1`, back end on port 8080 and front end on 5173, with no exposure beyond localhost.
- Single user, no authentication, no sharing, no real-time sync between tabs.
- Data survives restarts in a local H2 file database.
- Columns hold a required integer limit from 1 to 99; there is no unlimited column.
- Cards carry a title, description, due date and priority, and move between columns of the same board.
- Boards sort by `custom`, `date` or `priority`; sorting is a view and never rewrites the custom order.
- Cards are moved by mouse and by keyboard.

## Capabilities and Constraints

Boards, columns and cards can each be created, edited and deleted, with delete confirmations that state how many cards go with them. A new board starts with `To Do` (10), `In Progress` (3) and `Done` (10). Reordering columns is out of scope, as are labels, comments, assignees, search, notifications, cross-board moves and undo.

Technical constraints that shape the product: the API contract, error codes and sort semantics are fixed and changing them requires approval; the front end has no router; the front end never decides whether a move is allowed.

No product facts are deliberately undecided.

## Brand Commitments

The name is `Kanban` and stays generic — it is a tool, not a branded product. Column terminology is fixed by the spec (`To Do`, `In Progress`, `Done`; limits 10, 3, 10). Priority vocabulary is fixed: `low`, `medium`, `high`, `urgent`. There are no logos, illustrations, testimonials or brand assets, and none may be invented.

The visual direction is the category standard, played straight: familiar kanban conventions executed at full craft, with no irony and no smuggled quirk. This was chosen deliberately over a rolled design world. The craft bar is Linear, Height and Trello.

## Evidence on Hand

No real content exists yet: no user data, no screenshots, no case studies, no testimonials. Content used to design and demonstrate the board must be realistic board, column and card content — never lorem ipsum, and never invented customers, metrics or quotes.

## Product Principles

1. **The rule is enforced, not suggested.** No surface, request or race may produce an over-limit column. There is no escape hatch to design around.
2. **The server decides; the client displays.** The UI never sorts, never counts to decide whether a move is allowed, and never blocks a drop because a column looks full.
3. **The constraint is visible.** Fill level, the full state and every refusal are legible without hovering, and never by colour alone.
4. **Local and private.** One user, one machine, no accounts, and no runtime dependency on the network.
5. **The proof is part of the product.** A claim about the rule is only finished when a named test demonstrates it.

## Accessibility & Inclusion

WCAG 2.2 AA is a design commitment: keyboard operation for every action, managed focus in dialogs, contrast that holds for text and state, and reduced-motion respected. It is checked by review and by Impeccable's audit, not by a CI gate — `CONSTRAINTS.md` deliberately does not enforce accessibility scanning in V1.
