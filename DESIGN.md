---
name: Atomic Builder
description: A seminar-board editor for atomic flows that exports LaTeX macros exactly as drawn.
colors:
  slate: "#22302a"
  slate-raised: "#2b3b34"
  slate-sunk: "#1b2622"
  chalk: "#eceae2"
  chalk-soft: "rgba(236, 234, 226, 0.68)"
  chalk-faint: "rgba(236, 234, 226, 0.16)"
  chalk-hair: "rgba(236, 234, 226, 0.14)"
  chalk-yellow: "#f1d36a"
  chalk-pink: "#eba3b4"
  sheet: "#ffffff"
  ink: "#141414"
  sheet-grid: "#e8eae6"
  sheet-rule: "#d3d6d1"
  sheet-axis: "#8b918c"
  sheet-mark: "#22302a"
  ink-yellow: "#ffff00"
  ink-red: "#ff0000"
  ink-green: "#00a000"
typography:
  title:
    fontFamily: "Red Hat Text, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 700
    lineHeight: 1.45
  body:
    fontFamily: "Red Hat Text, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
  body-small:
    fontFamily: "Red Hat Text, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: 1.45
  label:
    fontFamily: "Red Hat Text, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 700
    lineHeight: 1.45
    letterSpacing: "0.1em"
  caption:
    fontFamily: "Red Hat Text, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.5
  code:
    fontFamily: "Red Hat Mono, ui-monospace, monospace"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.6
    fontFeature: "\"tnum\""
  math:
    fontFamily: "STIX Two Text, Times New Roman, serif"
    fontSize: "16px"
    fontWeight: 400
  key:
    fontFamily: "Red Hat Text, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 700
    lineHeight: 1.2
rounded:
  sheet: "2px"
  mark: "3px"
  control: "4px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  xxl: "24px"
components:
  button:
    backgroundColor: "transparent"
    textColor: "{colors.chalk}"
    typography: "{typography.body-small}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "32px"
  button-hover:
    backgroundColor: "{colors.slate-raised}"
  button-active:
    backgroundColor: "{colors.slate-sunk}"
  button-icon:
    width: "32px"
    height: "32px"
    padding: "0"
    rounded: "{rounded.control}"
  button-primary:
    backgroundColor: "{colors.chalk}"
    textColor: "{colors.slate}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    height: "40px"
    width: "100%"
  button-primary-hover:
    backgroundColor: "{colors.sheet}"
  button-danger:
    backgroundColor: "transparent"
    textColor: "{colors.chalk-pink}"
    rounded: "{rounded.control}"
    height: "32px"
  button-danger-solid:
    backgroundColor: "{colors.chalk-pink}"
    textColor: "{colors.slate}"
    rounded: "{rounded.control}"
    height: "32px"
  input:
    backgroundColor: "{colors.slate-sunk}"
    textColor: "{colors.chalk}"
    typography: "{typography.code}"
    rounded: "{rounded.control}"
    padding: "0 10px"
    height: "36px"
  choice:
    backgroundColor: "transparent"
    textColor: "{colors.chalk}"
    typography: "{typography.body-small}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "32px"
  choice-checked:
    backgroundColor: "{colors.slate}"
  list-row:
    backgroundColor: "transparent"
    textColor: "{colors.chalk}"
    padding: "10px 20px"
  list-row-selected:
    backgroundColor: "{colors.slate-raised}"
  code-block:
    backgroundColor: "{colors.slate-sunk}"
    textColor: "{colors.chalk}"
    typography: "{typography.code}"
    rounded: "{rounded.control}"
    padding: "12px"
  dialog:
    backgroundColor: "{colors.slate-raised}"
    textColor: "{colors.chalk}"
    rounded: "{rounded.control}"
    padding: "20px"
    width: "400px"
  sheet:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sheet}"
  placed-key:
    backgroundColor: "{colors.sheet-mark}"
    textColor: "{colors.chalk}"
    typography: "{typography.key}"
    rounded: "{rounded.mark}"
    padding: "2px 5px"
  placed-key-selected:
    textColor: "{colors.chalk-yellow}"
---

# Design System: Atomic Builder

## Overview

**Creative North Star: "The Seminar Board"**

Atomic flows are built the way they are taught: on a slate-green board, in chalk, beside a white sheet of paper that prints exactly as shown. The shell is two values (slate ground, chalk lettering) and carries no decoration of its own. Colour enters only in two places: as coloured chalk marking state on the board, and as the four LaTeX edge inks on the sheet. Everything the user manipulates is named by its exact macro, so the notation is never hidden behind an icon.

The editor is a dense, fixed three-column workbench (atom rail, figure sheet, sheet index plus LaTeX). Panels are separated by chalk hairlines, not shadows or cards; selection is shown by a second slate step and yellow chalk, never by a lifted surface. The sheet is the only bright object on screen, which makes it read as the printed figure rather than as another panel.

The world replaces the earlier pale-yellow MUI light theme entirely. MUI survives only as plumbing (the dialog shell and the theme object in `client/src/theme.js`, which mirrors these tokens); the visual system lives in CSS custom properties in `client/src/index.css`.

**Key Characteristics:**
- Two-value chrome: slate ground and chalk type; hue appears only as state or ink.
- Chalk hairline seams (1px at 14% chalk) instead of shadows or elevation.
- Every atom shown as a chalk drawing plus its name plus its macro in Red Hat Mono.
- A pure white figure sheet with black ink and the four LaTeX edge inks.
- Placed atoms keyed A, B, C between sheet and index; the key turns yellow chalk when selected.

## Colors

A slate-and-chalk board with two coloured chalks for state, set beside a white sheet carrying print inks.

### Primary
- **Board Chalk** (chalk): all UI type, glyph strokes in the atom rail, and the one filled primary action (Copy LaTeX). Primary emphasis on the board is chalk-on-slate inverted, not a hue.

### Secondary
- **Yellow Chalk** (chalk-yellow): state only. Focus rings, text selection, caret, checked choices, an expanded toggle, the selected index key and placed key, the "Changed since last copy" stale status, and macro names in the atom rail.

### Tertiary
- **Pink Chalk** (chalk-pink): destructive only. The Clear sheet outline button, its confirming solid button and question, and the copy-failed error.

### Neutral
- **Seminar Slate** (slate): the board ground behind every panel; also the ink of editing marks on the sheet (sheet-mark).
- **Raised Slate** (slate-raised): hover and selected rows, dialog and popover surfaces.
- **Sunk Slate** (slate-sunk): wells the user reads or types into: the LaTeX code block and text inputs; button active state.
- **Soft Chalk** (chalk-soft): secondary text, captions, section titles, index sub-lines.
- **Faint Chalk** (chalk-faint) and **Chalk Hair** (chalk-hair): borders on controls and the hairline seams between panels and rows.
- **Figure Sheet** (sheet) and **Print Ink** (ink): the canvas paper and its default ink; edge labels in math italic.
- **Sheet Grid / Sheet Rule / Sheet Axis** (sheet-grid, sheet-rule, sheet-axis): grid lines, the axis and empty-state border, and grid coordinates in Red Hat Mono.
- **LaTeX Inks** (ink, ink-yellow, ink-red, ink-green): the only edge colours. They are print values that match what the macro package renders, not UI accents, and appear only on the sheet and as swatches in the edge dialog.

### Named Rules
**The Two-Value Chrome Rule.** The shell is slate and chalk. Any hue on the board means state (yellow) or destruction (pink); if it means neither, it does not belong.

**The Inks Stay On Paper Rule.** The four LaTeX inks appear only on the white sheet and in the swatches that choose them. They are never used as UI accents.

## Typography

**Body Font:** Red Hat Text (with system-ui, sans-serif)
**Label/Mono Font:** Red Hat Mono (with ui-monospace), for macros, coordinates, zoom readout, kbd and the LaTeX block only
**Math Font:** STIX Two Text italic (with Times New Roman), for edge labels on the sheet only

**Character:** A plain, legible humanist sans for a tool used over long sittings, paired with its own mono for notation, so the macro text reads as part of the same hand. STIX italic gives sheet labels the look of the typeset figure.

### Hierarchy
- **Title** (700, 17px): wordmark, dialog heading, empty-state heading. There is no larger display size; the sheet is the hero.
- **Body** (400, 14px, 1.45): base UI text and the primary button label (at 700).
- **Body Small** (500, 13px): buttons, atom and index names, choices, shortcuts list.
- **Label** (700, 12px, 0.1em, uppercase): panel section titles (Atoms, On the sheet, LaTeX). Field labels in the dialog use the same role at 0.06em tracking.
- **Caption** (400, 12px, 1.5): stage caption, rail hint, LaTeX note, index sub-lines.
- **Code** (400, 13px, 1.6, tabular numerals): macros, coordinates, the LaTeX block; inputs use it at 14px.
- **Math** (italic, 16px): edge labels on the sheet.
- **Key** (700, 11px): the A/B/C keys on placed atoms.

### Named Rules
**The Notation Is Mono Rule.** Anything the user will paste into LaTeX (macro names, coordinates, label input) is set in Red Hat Mono; nothing else is.

## Layout

A fixed three-column workbench in CSS grid: 232px atom rail, flexible centre stage, 336px right panel, under a 52px top bar. The stage holds a one-line caption above the white sheet, which fills the remaining space (14px top, 24px side and bottom padding). The right panel stacks the placed-atom index (scrolls) over the LaTeX block (fixed), with Copy LaTeX at its foot and Clear sheet isolated 28px beneath.

Rows are full-bleed with 20px side insets and 1px chalk-hair top borders; there are no cards inside panels. Spacing rhythm runs on 4px steps (4, 8, 12, 16, 20, 24).

Responsive: at 1180px the columns narrow to 208px / 296px and the top-bar summary hides. At 860px the grid becomes a single column: the top bar wraps, the atom rail becomes a horizontally scrolling strip of 144px stacked tiles, the sheet takes 62vh (min 360px), and the panel follows below; side insets drop to 16px.

## Elevation & Depth

The system is flat. Depth is conveyed by slate steps (sunk, ground, raised) and chalk hairlines. The dialog explicitly removes MUI's shadow (`box-shadow: none`) and sits on raised slate with a faint chalk border. The only motion is a 160ms colour transition on controls, a 180ms "rise" (4px translate plus fade) on the shortcuts popover, and 200ms opacity recession on the sheet, all on `cubic-bezier(0.16, 1, 0.3, 1)`; reduced motion collapses all of them.

### Named Rules
**The Hairline Not Shadow Rule.** Surfaces separate by a 1px chalk hairline and a slate step. No box-shadows on the board.

**The Recede Rule.** Selecting a placed atom recedes the rest of the sheet (placed atoms to 32% opacity, unconnected edges to 25%) instead of highlighting the selection.

## Shapes

Nearly square. Controls, inputs, wells, dialog and popover use a 4px radius; kbd, placed keys and selection marks use 3px; the sheet and ink swatches use 2px. Borders are 1px chalk lines on the board. On the sheet, editing marks are a 1.5px dashed slate rectangle around the selected atom, slate-filled nodes at 45% (100% on hover), and white-filled handles with slate strokes for edge control points. Atom glyphs in the rail are drawn as round-capped 2px chalk strokes, filled where the atom is filled.

## Components

### Buttons
Quiet chalk outlines, with one inverted chalk slab for the action that matters.
- **Shape:** gently squared (4px), 32px tall, 12px side padding, 8px icon gap, 16px line icons.
- **Default:** transparent with a chalk-hair border and chalk text; hover raises to slate-raised; active sinks to slate-sunk. An expanded toggle turns border and text yellow chalk.
- **Icon:** 32px square, same treatment (zoom minus/plus).
- **Primary (Copy LaTeX):** full-width 40px slab of chalk with slate text at 700; hover brightens to white; carries its keyboard shortcut in a kbd. In the dialog it shrinks to 36px auto-width.
- **Danger:** pink chalk text and a 40% pink border; confirmation swaps to a solid pink button beside a neutral "Keep them".

### Chips (choices)
- **Style:** 32px outlined segments with faint chalk border, optional 14px ink swatch.
- **State:** checked turns the border yellow chalk on slate ground; focus shows the yellow ring.

### Inputs / Fields
- **Style:** 36px sunk-slate wells, faint chalk border, Red Hat Mono text, yellow chalk caret.
- **Focus:** border switches to yellow chalk; no glow.
- **Labels:** uppercase label role above the field.

### Navigation (top bar)
Wordmark (chalk glyph plus 17px bold name), a tabular flow summary in soft chalk, then a right-aligned group: Align to grid toggle, zoom minus / mono percentage readout / plus, Shortcuts popover. Bottom edge is a chalk hairline.

### Atom Rail (signature)
Each row is a 56x44 chalk drawing of the atom, its name in 13px chalk, and its macro beneath in yellow chalk mono. Rows are draggable and keyboard-placeable (Enter); hover raises to slate-raised.

### Sheet Index (signature)
Rows keyed A, B, C in a 28px column; macro in mono, then name and coordinates in soft chalk. The selected row takes slate-raised and a yellow key, matching the yellow key on the sheet.

### LaTeX Block
A sunk-slate well with a hairline border, 13px mono at 1.6, capped at 30vh. A status beside the title reads Copied (chalk), Changed since last copy (yellow, held until re-copy) or Copy failed (pink).

### Edge Properties Dialog
Raised slate, faint chalk border, 20px padding, 400px wide: title, soft-chalk intro, left/right label inputs side by side, ink choices with swatches, line-style choices, then right-aligned Keep defaults and Save edge.

## Do's and Don'ts

### Do:
- **Do** keep the board to slate and chalk; use yellow chalk (#f1d36a) only for selection, focus and stale state, and pink chalk (#eba3b4) only for destructive actions and errors.
- **Do** show every atom with its exact macro in Red Hat Mono beside its chalk drawing.
- **Do** separate surfaces with 1px chalk hairlines and slate steps.
- **Do** keep the figure sheet pure white with print inks, so the canvas looks like the compiled figure.
- **Do** isolate destructive actions below the primary one and confirm them inline.

### Don't:
- **Don't** add box-shadows, cards or lifted surfaces on the board.
- **Don't** use the LaTeX inks (yellow, red, green) as UI accents off the sheet.
- **Don't** introduce a blue accent or an unlabelled icon palette; the editor is not a generic light diagram tool.
- **Don't** set prose in Red Hat Mono or notation in Red Hat Text.
