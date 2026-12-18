---
version: 1
slug: "frontend-src-features-auth-authscreen-tsx"
primary_target: "frontend/src/features/auth/AuthScreen.tsx"
related_targets: ["frontend/src/components/Header.tsx","frontend/src/features/auth/AuthGate.tsx"]
---

# Surface: auth gate, login/signup and authenticated header

- Mode: Operate
- Target: `frontend/src/features/auth/AuthScreen.tsx`, `frontend/src/features/auth/AuthGate.tsx`, `frontend/src/components/Header.tsx`
- Audience: Pedro and any registered local user arriving cold or after a session expires; a reviewer opening the app cold.
- Job: get into the board with the least ceremony, or recover from an expired session without losing trust in the app; see who is signed in and leave safely.
- Craft bar: Linear, Height, Trello.
- Scope: the auth gate (session loading/error, login/signup screen), the header's identity/profile/logout controls, and the minimal read-only profile destination needed to make the profile control work. Board list and board view behavior stays unchanged once authenticated. No new visual world: inherit `DESIGN.md` tokens.

## Direction contract

THESIS: A quiet door into the same standing board — a familiar single-panel sign-in form and a compact identity header, never a marketing page or a decorative auth shell. The WIP rule stays the only unusual thing in the product.

OWN-WORLD: The `DESIGN.md` token sets verbatim: Paper Ground, Snow Surface, Hairline, Ink, Muted Ink, Signal Blue as the only action accent, Error Red for errors only; Geist at Heading/Title/Body/Label/Caption; 6px controls, 8px cards, 10px panels, one soft card shadow, full 1px borders. Both themes ship from the same semantic names.

STORY: The user lands, sees whether they are signed in, enters or creates an account on one screen, and reaches their boards; later they see their avatar and name in the header, can open their profile, or sign out in one click. Any expired session returns them here with a clean slate.

FIRST VIEWPORT: Top bar with Kanban at left and the Theme control at right, the same shell as the board list. Centered below at 32px: one Snow Surface panel, max-width ~24rem, with a segmented Log in / Sign up toggle, a Title heading, labelled fields, a single primary submit button, and inline Error Red text for server errors. When signed in, the header adds the user's avatar and display name as a profile control, plus a Log out action, keeping the title and theme control in place.

FORM: The category standard, the standing exit, inherited from the board view; seed: none (pinned) "The category standard, played straight."

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance.

## Boundaries

- No new visual world, palette, typeface, icon family or motion library; semantic tokens only, both themes.
- Auth errors are always text, never colour alone; login failures use the server's single generic message; signup field errors map to the field named by the server's message.
- Keyboard-first: every field labelled, toggle reachable, visible focus ring, no hover-only action.
- 320px viewport must not overflow horizontally; the header may wrap rather than clip the display name.
- No router dependency; the profile destination is React state.
- Unresolved: full profile editing and avatar upload/remove belong to Task 7; this surface only needs a working profile control destination.
