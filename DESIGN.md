---
name: Kanban
description: A localhost kanban board where the WIP limit is a server-enforced fact.
colors:
  ground-light: "#f8fafc"
  ground-dark: "#0b0f14"
  surface-light: "#ffffff"
  surface-dark: "#161c25"
  hairline-light: "#e2e8f0"
  hairline-dark: "#232b36"
  ink-light: "#0f172a"
  ink-dark: "#e6eaf0"
  muted-ink-light: "#475569"
  muted-ink-dark: "#9aa6b6"
  muted-surface-light: "#f1f5f9"
  muted-surface-dark: "#10161e"
  input-line-light: "#64748b"
  input-line-dark: "#7c8a9e"
  field-fill-light: "#f8fafc"
  field-fill-dark: "#0b0f14"
  capacity-empty-light: "#7b8695"
  capacity-empty-dark: "#5f6a79"
  accent-light: "#2563eb"
  accent-dark: "#7aa7ff"
  accent-soft-light: "#eff6ff"
  accent-soft-dark: "#1b2533"
  accent-soft-ink-light: "#1d4ed8"
  accent-soft-ink-dark: "#bfd3ff"
  amber-light: "#b45309"
  amber-dark: "#f0b429"
  amber-surface-light: "#fef3c7"
  amber-surface-dark: "#2a2110"
  amber-ink-light: "#92400e"
  amber-ink-dark: "#f0b429"
  red-light: "#b91c1c"
  red-dark: "#f87171"
  priority-low-light: "#2563eb"
  priority-low-dark: "#7aa7ff"
  priority-medium-light: "#a16207"
  priority-medium-dark: "#eab308"
  priority-high-light: "#c2410c"
  priority-high-dark: "#f97316"
  priority-urgent-light: "#9333ea"
  priority-urgent-dark: "#c084fc"
  avatar-blue-light: "#dbeafe"
  avatar-blue-ink-light: "#1e3a8a"
  avatar-blue-dark: "#1b2a47"
  avatar-blue-ink-dark: "#bfd3ff"
  avatar-teal-light: "#ccfbf1"
  avatar-teal-ink-light: "#115e59"
  avatar-teal-dark: "#123330"
  avatar-teal-ink-dark: "#99f6e4"
  avatar-green-light: "#dcfce7"
  avatar-green-ink-light: "#166534"
  avatar-green-dark: "#142e1f"
  avatar-green-ink-dark: "#86efac"
  avatar-rose-light: "#ffe4e6"
  avatar-rose-ink-light: "#9f1239"
  avatar-rose-dark: "#351a22"
  avatar-rose-ink-dark: "#fda4af"
  avatar-indigo-light: "#e0e7ff"
  avatar-indigo-ink-light: "#3730a3"
  avatar-indigo-dark: "#1e2346"
  avatar-indigo-ink-dark: "#c7d2fe"
  avatar-sand-light: "#f5ecd4"
  avatar-sand-ink-light: "#6b4e16"
  avatar-sand-dark: "#2d2617"
  avatar-sand-ink-dark: "#e6cc8f"
typography:
  heading:
    fontFamily: "Geist Variable, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: "2rem"
    letterSpacing: "-0.025em"
  title:
    fontFamily: "Geist Variable, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: "1.75rem"
  body:
    fontFamily: "Geist Variable, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: "1.5rem"
  label:
    fontFamily: "Geist Variable, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: "1.25rem"
  caption:
    fontFamily: "Geist Variable, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: "1rem"
rounded:
  control: "6px"
  card: "8px"
  panel: "10px"
spacing:
  base: "4px"
  stack: "8px"
  inset: "12px"
  gutter: "16px"
  section: "24px"
  page: "32px"
components:
  button-primary:
    backgroundColor: "{colors.accent-light}"
    textColor: "{colors.surface-light}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "32px"
  button-outline:
    backgroundColor: "{colors.ground-light}"
    textColor: "{colors.ink-light}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "32px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ink-light}"
    rounded: "{rounded.control}"
    size: "32px"
  input:
    backgroundColor: "{colors.ground-light}"
    textColor: "{colors.ink-light}"
    rounded: "{rounded.control}"
    padding: "6px 12px"
  board-row:
    backgroundColor: "{colors.surface-light}"
    textColor: "{colors.ink-light}"
    rounded: "{rounded.card}"
    padding: "8px 16px"
  menu-content:
    backgroundColor: "{colors.surface-light}"
    textColor: "{colors.ink-light}"
    rounded: "{rounded.card}"
    padding: "4px"
  menu-item:
    backgroundColor: "transparent"
    textColor: "{colors.ink-light}"
    rounded: "{rounded.control}"
    padding: "4px 32px 4px 6px"
---

# Design System: Kanban

## Overview

**Creative North Star: "The Standing Board"**

Kanban is an Operate surface: the user is between builds, glancing at what is in flight, moving a card, and trusting the server's answer. The design is the category standard played straight — the most familiar, best-built version of a kanban board — so the one unusual thing, the hard WIP limit, reads as a fact rather than a feature. Familiarity is not blandness here; it is the point. Every affordance should feel like it has always worked this way.

The system is quiet and precise. One workhorse sans, one accent, one soft shadow, and hairline separation. Light and dark are two complete token sets, not one inverted into the other: semantic colours are chosen per theme and checked for contrast in both. Nothing is decorative for its own sake. The shell, the auth gate, the authenticated header, the board list, and the theme control carry this system; the board view (Task 22b) inherits it and adds the one signature move, the capacity meter.

**Key Characteristics:**
- One typeface, Geist, at a small, confident scale.
- One soft card shadow; depth otherwise comes from hairlines and tonal surfaces.
- Amber marks full and overdue, and the `medium` priority dot; red marks errors only.
- The priority ladder is blue → mustard → orange → purple, carried by the dot while the word stays.
- Both themes ship; System, Light and Dark are all first-class.
- State is never colour alone; every mark carries text or an icon.
- Avatars use one shared component: the uploaded image, or 1–2 initials on a quiet identity tone from a stable user-id hash.
- The capacity meter is the only signature move; it does not grow into decoration.

## Colors

The palette is a cool, low-noise workspace: paper ground, snow surfaces, ink text, one blue accent, a four-step priority ladder, and amber reserved for capacity. Values are defined twice in `frontend/src/index.css`, under `:root` and `.dark`, and reach components only through the semantic token names in `@theme inline`.

### Primary
- **Signal Blue** (`#2563eb` light / `#7aa7ff` dark): the only action accent. Primary buttons, focus rings, selected states, the capacity meter's filled segments, and the quietest priority dot (`low`). On dark, the accent lightens and its foreground flips to ground so text stays legible.
- **Soft Signal** (`#eff6ff` light / `#1b2533` dark): the accent's tinted hover and menu-highlight surface, never a large background.
- **Soft Signal Ink** (`#1d4ed8` light / `#bfd3ff` dark): the text and icon colour that sits on Soft Signal.

### Neutral
- **Paper Ground** (`#f8fafc` light / `#0b0f14` dark): the page and form-field fill.
- **Snow Surface** (`#ffffff` light / `#161c25` dark): cards, menus, and popovers.
- **Quiet Muted** (`#f1f5f9` light / `#10161e` dark): the ghost-button hover surface and quiet fills.
- **Hairline** (`#e2e8f0` light / `#232b36` dark): borders and separators. Decorative only; never the only cue for an input boundary.
- **Capacity Empty** (`#7b8695` light / `#5f6a79` dark): the unfilled slots of the capacity meter. It encodes the limit, so it is information rather than decoration and clears 3:1 on Quiet Muted where Hairline does not.
- **Input Line** (`#64748b` light / `#7c8a9e` dark): the stronger boundary on form controls, so a field is identifiable without relying on the hairline.
- **Field Fill** (`#f8fafc` light / `#0b0f14` dark): the inside of a field. It equals Paper Ground on light, where a field sits on the lighter dialog; on dark it drops to ground, because a near-black fill on a card-coloured dialog erases the field's boundary.
- **Ink** (`#0f172a` light / `#e6eaf0` dark): primary text.
- **Muted Ink** (`#475569` light / `#9aa6b6` dark): secondary text, labels, empty states.

### Semantic
- **Full Amber** (`#b45309` light / `#f0b429` dark): the full column marker and overdue dates. The light value is dark enough for text on Paper Ground; the dark value is bright enough for text on Ground.
- **Amber Surface** (`#fef3c7` light / `#2a2110` dark): the tinted pill behind the full marker.
- **Amber Ink** (`#92400e` light / `#f0b429` dark): the text on Amber Surface.
- **Error Red** (`#b91c1c` light / `#f87171` dark): errors only. Never used for WIP, overdue or priority state. The light value is dark enough to clear 4.5:1 both as text on Paper Ground and as text on its own 10% tint, which is how the quiet delete affordances are drawn.

### Priority
The ladder is a separate semantic scale, used only on the priority dot inside the badge. It runs calm to loud in four steps, and every dot clears 3:1 against Quiet Muted, the pill surface, in both themes. Purple is reserved for `urgent`; nothing else in the system uses it.
- **Priority Low** (`#2563eb` light / `#7aa7ff` dark): blue, the quietest step. It shares Signal Blue's value; context separates them (an 8px dot beside a word is not a button).
- **Priority Medium** (`#a16207` light / `#eab308` dark): a mustard, not a lemon. The pale yellow that reads as "yellow" at full size drops under 3:1 at 8px; this step does not.
- **Priority High** (`#c2410c` light / `#f97316` dark): orange, the step below urgent.
- **Priority Urgent** (`#9333ea` light / `#c084fc` dark): purple, the loudest step and the one hue the rest of the system never uses. It deliberately leaves red to errors, so an urgent card and an error message cannot be confused; the word still carries the meaning.

### Avatar Identity
Six quiet surface/ink pairs used only by the shared Avatar initials fallback. They are identity tones, not state or priority colours, and every pair clears 4.5:1 in both themes. The tone comes from a stable hash of the user id, so it stays put when the display name changes; initials update instead.
- **Avatar Blue** (`#dbeafe` light / `#1b2a47` dark surface; `#1e3a8a` / `#bfd3ff` ink): 8.49:1 light, 9.52:1 dark.
- **Avatar Teal** (`#ccfbf1` / `#123330`; `#115e59` / `#99f6e4` ink): 6.73:1 light, 10.80:1 dark.
- **Avatar Green** (`#dcfce7` / `#142e1f`; `#166534` / `#86efac` ink): 6.49:1 light, 10.38:1 dark.
- **Avatar Rose** (`#ffe4e6` / `#351a22`; `#9f1239` / `#fda4af` ink): 6.68:1 light, 8.40:1 dark.
- **Avatar Indigo** (`#e0e7ff` / `#1e2346`; `#3730a3` / `#c7d2fe` ink): 8.06:1 light, 10.17:1 dark.
- **Avatar Sand** (`#f5ecd4` / `#2d2617`; `#6b4e16` / `#e6cc8f` ink): 6.54:1 light, 9.56:1 dark.

### Named Rules
**The Initials Rule.** Avatar tones are identity, never state. The shared Avatar shows the uploaded image or 1–2 initials (fallback username, `?` when blank) on a tone from the user-id hash; the accessible name always carries the person's name. Never use an avatar tone to signal priority, capacity or error.
**The One Accent Rule.** Signal Blue is the only action accent. Its rarity is what makes it read as an action, not decoration. It is also the quietest priority dot: the badge's dot-plus-word shape and the capacity meter's weight keep the hue from turning into a second action colour.
**The Amber Means Capacity Rule.** Amber is reserved for full columns, overdue dates, and the `medium` priority dot. Each of those states always carries its own word (`Full`, `Overdue`, `medium`), so the shared hue never has to be decoded on its own. Red never stands in for capacity.

## Typography

**Display Font:** Geist Variable (with ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif)
**Body Font:** Geist Variable (same stack)
**Label/Mono Font:** none; one typeface is the system.

**Character:** Geist is a workhorse: neutral, slightly technical, and precise at small sizes. It carries the category-standard brief without becoming a costume. The font is self-hosted as a committed latin `woff2` (`frontend/public/fonts/geist-latin-wght-normal.woff2`, SIL OFL 1.1) with `font-display: swap`, a preload, and a system fallback stack. There are no third-party font requests.

### Hierarchy
- **Heading** (600, 1.5rem/2rem, -0.025em): the app title and the board name.
- **Title** (600, 1.125rem/1.75rem): section headings such as `Boards`.
- **Body** (400, 1rem/1.5rem): board rows and prose.
- **Label** (500, 0.875rem/1.25rem): form labels, buttons, menu items, and error messages.
- **Caption** (500, 0.75rem/1rem): menu group labels such as `Theme`.
- **Numeric** (400–600, tabular): column counts, limits, and due dates use `tabular-nums` so digits do not shift.

### Named Rules
**The One Voice Rule.** One typeface, no display face, no monospace costume. Emphasis comes from weight and size, never from a second family.

## Layout

The shell is a centered column, max-width 80rem, with 2rem (32px) page padding at `sm` and above and 1.5rem (24px) below it. The header holds the title at the left and one right-aligned cluster at the right: the profile control, Log out and the theme control when signed in, or just the theme control when signed out. Below `sm` that cluster wraps to a right-aligned second row rather than clipping the display name. The auth gate uses the same shell and centers one panel (max-width 24rem) 48px (`mt-12`) below the header; the profile destination sits 48px (`mt-12`) below the header in the same content column. The board list sits 48px (`mt-12`) below the header as a single column of full-width rows with an 8px stack gap; the create form uses a 12px inner gap and switches from stacked to inline at `sm`.

The board view (Task 22b) uses equal columns with a 16px gutter. A lane never narrows below 16rem, so adding a column never squeezes the ones already there: the lanes grow to fill the space while they fit, and the board scrolls horizontally once they do not, at every width. Below 1024px the scroller snaps lane to lane; above it, scrolling is continuous. On a phone a lane always leaves a 16px sliver of the next lane visible, so the second column is discoverable without guessing a swipe. The scroller is keyboard-focusable with a visible focus ring, so columns beyond the first stay reachable without a pointer. Columns are never stacked on a phone: a kanban board that becomes a vertical list stops being a board.

From 1024px up the board owns the viewport: the shell becomes a fixed-height column, each lane fills the height left below the header, and a lane's card list scrolls inside its own column, so a long lane never grows the page. Below 1024px the page scrolls normally and the lanes size to their content. Lane width never depends on its name: a long column name truncates instead of widening the column.

**The Page Rhythm Rule.** 32px around the page, 16px between groups, 8px inside a group. Spacing tightens by halving, never by guessing. The scale is Tailwind's default 4px unit (`p-8`, `gap-4`, `gap-2`); there are no custom spacing tokens.

## Elevation & Depth

The system is flat with one soft card shadow: `0 1px 2px rgb(15 23 42 / 0.06), 0 1px 3px rgb(15 23 42 / 0.08)`. Cards, board rows, and menus use it. Menus add a 1px `foreground/10` ring on top, which is a boundary, not a second shadow. Everything else separates with a 1px hairline or a tonal surface change. There are no glows, no coloured halos, and no second shadow vocabulary.

### Shadow Vocabulary
- **Card** (`0 1px 2px rgb(15 23 42 / 0.06), 0 1px 3px rgb(15 23 42 / 0.08)`): board rows, cards, and popover menus. On dark the same offsets and blur are drawn in black (`0 1px 2px rgb(0 0 0 / 0.4), 0 1px 3px rgb(0 0 0 / 0.32)`), because a slate shadow on a near-black ground is invisible; the card stays seated rather than pasted on. The lifted drag preview deepens the same recipe while it is in the air.

### Named Rules
**The One Shadow Rule.** If it is not a raised card or menu, it does not cast a shadow.

## Shapes

Controls are 6px, cards and menus are 8px, panels are 10px. Borders are full, 1px, and drawn on all sides; there are no one-sided bars, inset strips, or decorative rules. No gradients, textures, stamps, or custom scrollbars. The form language is the familiar rounded rectangle, executed precisely.

## Components

### Buttons
- **Shape:** 6px radius, 32px height, 12px horizontal padding.
- **One scale:** every button is 32px tall, on a card, in a lane header and in the board header. Two sizes are deliberate exceptions: the card drag handle is 44px because it is the touch and keyboard target, and the sort control is a segmented toggle at 28px, which is a segmented control rather than a button.
- **Primary:** Signal Blue background, Snow text on light and Ground text on dark, 14px/500 label; hover at 90% primary.
- **Outline:** Paper Ground background, 1px Hairline border, Ink text; hover fills Quiet Muted.
- **Ghost / Icon:** transparent at rest, Quiet Muted on hover, 32px square. The theme trigger is a ghost icon button with `aria-label="Theme"`.
- **Destructive:** Error Red background with `--destructive-foreground` text, hover at 90%. Only the confirm action inside a destructive dialog is filled; the delete affordances in the card, column and board headers stay ghost buttons whose label is Error Red.
- **Press on touch:** the quiet header actions (card, lane and board Edit/Delete) fill on press (`active`) rather than on hover only, because a touch press on a card belongs to the lane's scroller and its hover state fades while the finger is still down. Pointer users still get the hover fill.
- **Focus:** a 3px solid ring in the ring colour on `:focus-visible`; disabled at 60% opacity.

### Toasts
- **Surface:** Snow Surface, 1px Hairline, one Card shadow, 6px control radius (a toast sits inside the working surface, not above it as a panel), 14px text.
- **Error:** Error Red text and icon on a 10% Error Red tint with a 30% Error Red border. An error reads as an error before its icon does; every other toast stays neutral.

### Inputs / Fields
- **Style:** Field Fill background, 1px Input Line, 6px radius, 6px 12px padding, Ink text. The native date picker's glyph is tinted from Muted Ink so it stays visible on both fills.
- **Focus:** border shifts to Signal Blue and a 3px solid ring in the ring colour appears.
- **Error:** Error Red text; the message is always text, never a red border alone.

### Cards / Containers
- **Corner Style:** 8px for board rows and cards, 10px for panels.
- **Background:** Snow Surface.
- **Shadow Strategy:** the one Card shadow.
- **Border:** 1px Hairline.
- **Internal Padding:** 8px 16px for a board row and for a card in a lane; 16px for a panel; 24px for the auth gate and profile panels.

### Navigation and Menus
- **Theme menu:** Snow Surface popover, 8px radius, 4px padding, one Card shadow and a 1px `foreground/10` ring, sized to its labels rather than to the 32px icon trigger. Items are 6px radius, 14px, with a 12px/500 muted `Theme` label. Selected items show a check mark, not colour alone.
- **Board list:** Title `Boards` at the Heading step, 32px below the app title, then the create form and an 8px stack of full-width rows. Each row is a button that opens the board view (Task 22b).
- **Dialog titles:** Title weight at 16px with the typeface's own line box; no `leading-none`, which clips a descender ("Delete column?").

### Auth Gate, Header and Profile
- **Auth gate:** one Snow Surface panel, 10px panel radius, 24px inset, one Card shadow and 1px Hairline, centered in the standing shell. A 28px segmented `Log in` / `Sign up` toggle sits at the top; the selected segment carries a Snow Surface fill, a 1px Signal Blue ring and a check icon, so the mode is never colour alone. The Title heading reads `Welcome back` for login and `Create your account` for signup; the toggle and submit button both use `Log in` / `Sign up`.
- **Auth fields:** labelled 32px fields with the same Input Line boundary and 3px focus ring as the board forms. Signup hints (`3–30 lowercase letters, digits or underscores.` and `8–72 characters.`) are visible only until that field has an error; the error replaces the hint in Error Red. The password field carries a 32px ghost reveal button inside its right edge with `aria-pressed` and a `Show password` / `Hide password` name. Errors use human sentence-case copy mapped to the field the server named; invalid login uses the single generic message at form level.
- **Auth feedback:** the full-width primary submit button keeps its `Log in` / `Sign up` label and disables while pending; a quiet `Logging in…` / `Signing up…` status line appears while the request is in flight. Client validation mirrors the server rules before the request and surfaces all field errors together; focus moves to the first invalid field or the form error alert. A mid-session 401 shows a Quiet Muted notice (`Your session ended. Log in to continue.`) above the toggle and preserves the username.
- **Header identity:** the profile control is a bordered Snow Surface chip holding the 24px shared Avatar and the truncated display name; when the profile view is open it fills Quiet Muted and sets `aria-current="page"`. `Log out` is a ghost button with the LogOut icon plus its label, switching to `Logging out…` while pending; the Theme trigger stays the 32px ghost icon button. Display names truncate only in the header and wrap on the profile screen.
- **Profile screen:** a React-state destination (not a modal, no router) reachable from the header on the board list and board view, preserving the selected board on Back. A labelled ghost `Back to boards` button with the ArrowLeft icon and visible text sits beside the `Profile` Title heading; one Snow Surface panel (`max-w-md`, 24px inset, 10px panel radius, one Card shadow, 1px Hairline) holds the 64px shared Avatar beside the wrapping display name and read-only `@username`, then the display-name form, then the avatar form with a 16px group gap. Opening the profile focuses its heading; Back returns focus to the header profile control.
- **Profile forms:** the display-name field is labelled `Display name`, capped at 60 characters, with a quiet `1–60 characters.` hint that is replaced by the error, and a primary `Save changes` button disabled while the trimmed value equals the saved name or a mutation is in flight; client validation mirrors the server (trimmed 1–60), server validation maps the display-name rule to human sentence-case copy while keeping other server detail, and saving updates the preview, header and cached user with a quiet `Display name saved.` status. The avatar form has a labelled `Avatar image` file input accepting PNG, JPEG or WebP, visually hidden behind a 32px outline-style `Choose image` control with the selected filename (truncating at narrow widths, full name in `title`) or `No image chosen`; the persistent hint reads `PNG, JPEG or WebP, up to 2 MB.`. Choosing a file validates it immediately (wrong type, empty, or over 2 MB) and blocks `Upload avatar` while invalid; the outline `Upload avatar` button stays disabled until a valid file is chosen, and a ghost Error Red `Remove avatar` action appears only when an uploaded avatar exists, keeping Error Red and a Quiet Muted hover. Server errors appear inline in Error Red while the chosen file stays selected, and a failed remove clears the chosen file. The two forms serialize their mutations (one pending at a time), and the avatar preview dims with `aria-busy` while an avatar request is in flight. Pending states read `Saving…`, `Uploading…` and `Removing…`; success statuses read `Display name saved.`, `Avatar updated.` and `Avatar removed.`; one persistent polite live region announces every change. Focus moves to the field or alert on error and to the file input after upload/remove so removing the button never drops focus to `<body>`.

### Avatar
- **Shape and size:** one shared `Avatar` component, always a circle with a full 1px Hairline border. Sizes: 24px (`sm`, header), 32px (`md`, members/cards), 64px (`lg`, profile preview); initials are 12px / 14px / 24px `font-medium`.
- **Content:** the uploaded image (`object-cover`) when `avatarUrl` is present; otherwise 1–2 uppercase initials from the first and last display-name parts (first two letters for a single part), falling back to the username and then `?` when both are blank. Initials split by grapheme so emoji/surrogate pairs stay intact. The tone is `avatarToneIndex(userId)` over the six Avatar Identity tones; initials update with the display name, the tone stays stable for the user.
- **Refresh and fallback:** a replaced upload keeps the server's stable `/api/users/{id}/avatar` URL, so the front end bumps a per-URL display revision (`?v=N`) on the next upload and every Avatar consumer fetches the new bytes; a first upload keeps the plain URL. A failed image load falls back to the initials/identity-tone avatar instead of showing a broken image.
- **Accessible name:** images use `alt` and the initials fallback uses `role="img"` with `aria-label`, both `<name> avatar` (`User avatar` when both names are blank). The initials text is never the only carrier of the name.

### Signature Patterns (board view, Task 22b)
- **Capacity meter:** the one signature move. Segmented, one segment per slot: a filled slot is solid Signal Blue, an unfilled slot is a 1px Capacity Empty outline, so the limit is countable in both states. Past 16 slots a segment stands for a group of slots and the fill becomes proportional, because a segment narrower than about 6px stops reading as one and would force the lane wider than its share. A full column turns the meter and the pill amber and adds the word `Full` plus an icon. The `Full` pill sits in the header text row, beside the count, so it never changes the meter's width.
- **Fill readout:** `count/limit` in tabular numerals, always visible, never hover-only. The visual fraction is hidden from assistive tech and replaced by `N of M cards`.
- **Priority badge:** a dot plus the word (`low`, `medium`, `high`, `urgent`), never colour alone. The dot runs the priority ladder — blue, mustard, orange, purple — so the order reads before the word does. Colour sits only on the dot: the pill stays Quiet Muted with Muted Ink text, which keeps the card quiet while the hue escalates. The word is always present, so a priority is never colour alone.
- **Loading:** three lane-shaped skeletons and a title placeholder hold the board's geometry while it loads, so the lanes do not jump into place. Static, no shimmer; the state is announced as `Loading board…`.
- **Card chrome:** the title row carries the 44px grip and the meta row carries the priority badge, the due date and two 32px ghost actions. `Edit` and `Delete` are written out on a card, where they are the primary way in; in a lane or board header they are icon-only, where the surface has no room for verbs.
- **Overdue date:** amber text plus an icon or the word `Overdue`, never colour alone. A due date is written `Dec 11` — month and day, no year — and the `<time>` element keeps the exact `yyyy-MM-dd` in `dateTime`.
- **Add-lane tile:** the empty slot that creates a column: Quiet Muted fill, 1px dashed Hairline, Muted Ink, 32px tall and lane-wide; hover fills Soft Signal. It is the only dashed control, because it stands for an empty lane rather than a button sitting on one.

### Motion
- **Durations:** 120ms for state changes, 180ms for standard transitions, 240ms for panel and menu entrances.
- **Easing:** `cubic-bezier(0.2, 0, 0, 1)`.
- **What animates:** CSS keyframes from `tw-animate-css`, driven by Radix `data-state`, answer a user action (menu open/close, dialog enter/exit, toast). There is no ambient or looping motion.
- **Reduced motion:** `prefers-reduced-motion: reduce` collapses animation and transition durations to 0.01ms and disables smooth scrolling.
- **Draggable cards:** no layout or reflow animation. `@dnd-kit` writes `transform` to the dragged element; a reflow animation on the same node would fight it. Dragging arrives in Task 28.

### Token map

The CSS variables below are the normative source; the frontmatter records the values. Both `:root` and `.dark` define the full set.

| Token | Role |
|---|---|
| `--background` | Page ground and field fill |
| `--foreground` | Primary text |
| `--card` / `--card-foreground` | Raised card surface and its text |
| `--popover` / `--popover-foreground` | Menu surface and its text |
| `--primary` / `--primary-foreground` | Accent action and its text |
| `--secondary` / `--secondary-foreground` | Secondary surface and its text (reserved for later controls) |
| `--muted` / `--muted-foreground` | Quiet surface and secondary text |
| `--accent` / `--accent-foreground` | Hover and selected surface and its text |
| `--destructive` / `--destructive-foreground` | Error action and its text |
| `--border` | Hairline separators |
| `--input` | Form-control boundary |
| `--field` | Form-control fill; equals `--background` on light, drops to ground on dark so the field reads on a dialog |
| `--ring` | Focus ring |
| `--full` / `--full-surface` / `--full-foreground` | Full-column marker (board view, Task 22b) |
| `--capacity-empty` | Unfilled capacity-meter slots; clears 3:1 on `--muted` |
| `--overdue` | Overdue date (Task 23) |
| `--error` | Error text |
| `--priority-low` / `--priority-medium` / `--priority-high` / `--priority-urgent` | Priority dot ladder: blue, mustard, orange, purple; each clears 3:1 on `--muted` |
| `--avatar-1` … `--avatar-6` / `--avatar-1-foreground` … `--avatar-6-foreground` | Avatar identity tones: blue, teal, green, rose, indigo, sand surfaces and their inks; each initials pair clears 4.5:1 in both themes |
| `--radius-control` / `--radius-card` / `--radius-panel` / `--radius` | 6px / 8px / 10px and the shadcn compatibility alias |
| `--duration-fast` / `--duration-base` / `--duration-slow` | 120 / 180 / 240ms, exposed as Tailwind `duration-fast` / `duration-base` / `duration-slow` |
| `--ease-standard` | Default easing, exposed as Tailwind `ease-standard` |
| `--shadow-card` | The one card and menu shadow, exposed as Tailwind `shadow-card` |
| `--font-sans` | The Geist stack, exposed as Tailwind `font-sans` |

## Do's and Don'ts

### Do:
- **Do** use semantic tokens from `frontend/src/index.css` in every component; both themes resolve from the same names.
- **Do** keep the one typeface and use `tabular-nums` for counts, limits, and due dates.
- **Do** pair every state colour with text or an icon: `Full`, `Overdue`, a priority word, an error message.
- **Do** keep one shadow and full 1px borders.
- **Do** make every action reachable by keyboard with a visible focus ring and an accessible name.
- **Do** keep auth and header inside the standing shell: title left, identity and theme grouped right, same panel and control tokens; move focus to the destination heading or first invalid field after a view or error transition.
- **Do** write auth errors as human sentence-case copy and map server field errors to the field they name.
- **Do** render every avatar through the shared Avatar component with its initials/identity-tone fallback and accessible name.
- **Do** self-host assets; first paint makes no third-party requests.

### Don't:
- **Don't** use raw hex values or bare `slate-*` classes in components; that is what the token layer is for.
- **Don't** use colour alone for full, overdue, priority, or error state.
- **Don't** add gradients, textures, stamps, decorative rules, or custom scrollbars.
- **Don't** add a second typeface, a JavaScript animation library, or ambient motion.
- **Don't** animate reflow or layout on a draggable card; `@dnd-kit` owns its transform.
- **Don't** style an over-limit or soft-warning state. It does not exist in this product.
- **Don't** hide an action behind hover alone; every affordance is labelled and keyboard-reachable.
- **Don't** let a selected auth mode rely on a subtle shade alone; pair the primary ring with a check icon in both themes.
- **Don't** use avatar identity tones for priority, capacity or error state, or hide the person's name behind colour alone.
- **Don't** use an icon-only control where a verb fits, such as the profile screen's Back to boards action.
