---
version: 1
slug: "frontend-src-components-boardview-tsx"
primary_target: "frontend/src/components/BoardView.tsx"
related_targets: []
---

# Surface: board view

- Mode: Operate
- Target: `frontend/src/components/BoardView.tsx`
- Audience: Pedro, between builds, glancing at the board; a reviewer opening it cold.
- Job: see what is in flight and what is full, move a card, and trust the server's answer.
- Craft bar: Linear, Height, Trello.
- Scope: the board view and its column, card, dialog, toast, sort and theme chrome. The board list is untouched beyond inheriting the tokens.

## Direction contract

THESIS: A kanban board that refuses to be clever. The WIP limit is the only unusual thing on screen; everything around it is the most familiar, best-built version of the category, so the rule reads as a fact rather than a feature.

OWN-WORLD: Two token sets, one system. Light: `#F8FAFC` ground, white cards, `#E2E8F0` hairlines, `#0F172A` ink, `#2563EB` accent. Dark: `#0B0F14` ground, `#161C25` cards, `#232B36` hairlines, `#E6EAF0` ink, `#7AA7FF` accent. Amber marks full and overdue (`#B45309` light, `#F0B429` dark); red marks errors only (`#DC2626` / `#F87171`). One workhorse sans (Geist), 8px cards, 10px panels, 6px controls, one soft card shadow and nothing else. No textures, stamps, gradients, decorative rules or custom scrollbars.

STORY: In one glance the user sees three columns, their counts, and which one is full; they drag a card, and the server's answer — not the UI's guess — becomes the board.

FIRST VIEWPORT: Top bar with the board name at the left, a segmented custom/date/priority control, a theme control, and New card at the right. Three equal columns; each header is the name, a segmented capacity meter, and `count/limit`. Cards carry a title, then a priority row (dot plus word) and a due date. A full column's meter and pill are amber and read "Full".

FORM: The category standard, the standing exit, chosen deliberately; seed:02a40558eceff713.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance.

## Boundaries

- Both themes ship. The control offers System, Light and Dark, defaults to System, and persists the choice. The resolved theme is applied before first paint, so no flash of the wrong one.
- Semantic colours are chosen per theme, never inverted. Contrast is re-checked in both.
- Horizontal scroll with snap below 1024px; never stacked columns on a phone.
- No hover-only affordances: every action is reachable by keyboard and labelled.
- The capacity meter is the one signature move. It must not grow into decoration.
- Unresolved: none.
