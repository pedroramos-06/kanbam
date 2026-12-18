---
version: 1
slug: "frontend-src-features-profile-profilescreen-tsx"
primary_target: "frontend/src/features/profile/ProfileScreen.tsx"
related_targets: ["frontend/src/components/Avatar.tsx","frontend/src/components/Header.tsx","frontend/src/features/auth/AuthenticatedApp.tsx"]
---

# Surface: profile screen and shared Avatar

- Mode: Operate
- Target: `frontend/src/features/profile/ProfileScreen.tsx`, `frontend/src/components/Avatar.tsx`
- Audience: Pedro and any registered local user who opens their profile from the header to change their display name or avatar; a reviewer checking the identity flow.
- Job: see who you are at a glance, edit the display name and avatar with clear validation and feedback, and get back to exactly where you were (boards list or the open board).
- Craft bar: Linear, Height, Trello.
- Scope: the dedicated profile screen (large avatar preview, read-only username, display-name form, avatar upload/remove, back control) and the shared `Avatar` component used by the header and profile (and later by sharing/assignment). No new visual world: inherit `DESIGN.md` tokens and the existing shell/panel vocabulary.
- Assumptions (delegated run, no interactive discovery round): the spec, `tasks/plan.md` and `DESIGN.md` settle the job, audience, layout and states; only the avatar palette tokens are new and are documented in `DESIGN.md` by `document`.

## Direction contract

THESIS: A calm identity page in the same standing board — one Snow Surface panel that shows the person, lets them correct their name or picture, and returns them to their work without ceremony.

OWN-WORLD: The `DESIGN.md` token sets verbatim: Paper Ground, Snow Surface, Hairline, Ink, Muted Ink, Signal Blue as the only action accent, Error Red for errors only; Geist at Heading/Title/Body/Label/Caption; 6px controls, 8px cards, 10px panels, one soft card shadow, full 1px borders. Both themes ship from the same semantic names. Avatars add six quiet identity tones (blue, teal, green, rose, indigo, sand), each a tinted surface with a high-contrast ink, defined as semantic tokens in both themes.

STORY: The header shows the current avatar and display name on every authenticated view. Opening the profile focuses the `Profile` heading; the panel shows the large avatar, display name and read-only `@username`, then the display-name form, then avatar upload/remove with visible type/size hints. Saving or uploading updates the header and profile preview immediately; removing returns to the deterministic initials/color avatar. Back returns focus to the header profile control and preserves the selected board when opened from a board.

FIRST VIEWPORT: Header at top with Kanban left and the identity cluster right (profile chip active, Log out, Theme). 32px below in the content column: a labelled ghost `Back to boards` button beside the `Profile` heading, then one Snow Surface panel (`max-w-md`, 24px inset, 10px panel radius, one Card shadow, 1px Hairline).

AVATAR: One shared `Avatar` component. Uploaded image when `avatarUrl` is present; otherwise 1–2 uppercase initials from the trimmed display name (fallback to username; `?` when both are blank) on a palette tone chosen by a stable hash of the user id. Initials update when the display name changes; the color stays stable for the user. Always exposes an accessible name (`<name> avatar`), including for the initials fallback (`role="img"`). Sizes: 24px in the header, 64px preview on the profile screen, with a 32px step available for later member/card use.

FORM: The category standard, played straight, inherited from the board and auth forms: labelled fields, Field Fill + Input Line boundary, 3px focus ring, client validation mirroring the server (display name 1–60 trimmed; avatar PNG/JPEG/WebP non-empty ≤ 2 MB), server errors shown as text in Error Red, pending labels/status, no hover-only actions. Avatar upload keeps the hint visible; remove is a ghost action with Error Red label, shown only when an uploaded avatar exists.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance.

## Boundaries

- No new visual world, palette family beyond the documented avatar tones, typeface, icon family or motion library; semantic tokens only, both themes.
- Avatar colors never carry meaning alone: initials and accessible name always present.
- Profile is a React-state view in `AuthenticatedApp`/`App`; no router dependency and no modal.
- Keyboard-first: every field labelled, visible focus ring, focus moves to the profile heading on open, to the invalid field/error on failure, and back to the header profile control on Back; removing an avatar must not drop focus to `<body>`.
- 320px viewport must not overflow horizontally; long display names wrap on the profile screen and truncate only in the header.
- Unresolved: none in Task 7 scope. Upload/remove confirmation and cropping are out of scope per `SPEC-identity`.
