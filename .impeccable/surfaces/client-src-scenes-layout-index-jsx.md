---
version: 1
slug: "client-src-scenes-layout-index-jsx"
primary_target: "client/src/scenes/layout/index.jsx"
related_targets: ["client/src/scenes/canvas/index.jsx"]
---

# Editor surface (Atomic Builder)

Scope: the single editor screen (route `/`): atom palette, figure canvas, placed-atom index, LaTeX export. Visitor mode: Operate.

Audience and job: deep-inference researchers and students building large atomic flows over long sittings, then pasting the exported macros into a LaTeX document. Task: place atoms, connect and bend edges, set edge properties, check the macros, copy LaTeX.

Constraints: visual + layout redesign plus essentials (labelled atoms with macro names, a visible LaTeX panel replacing the clipboard alert, keyboard hints, a teaching empty state). No undo/save/backend in scope. Notation must never be hidden: every atom is shown with its exact macro. Canvas must look like the printed figure.

Memorable moment: the moment the macro list updates beside the sheet as an atom lands, keyed to its mark.

Unresolved: target macro package name (see PRODUCT.md).

## Direction contract

THESIS: Atomic flows are built the way they are taught, on the seminar board. The shell is slate-green board with chalk lettering; the figure sheet is white paper that prints exactly as shown. Refuses the generic light diagram editor with a blue accent and an unlabeled icon palette.

OWN-WORLD: Slate green ground (#22302A family) with a second slate step for hover/selected rows, chalk-white type, chalk hairline seams instead of shadows, no elevation. Coloured chalk carries state only: yellow chalk for selection, focus and stale; pink chalk for destructive. Atoms in the palette are drawn as chalk strokes. The sheet is pure white with black ink and the four LaTeX edge inks (black, yellow, red, green). Red Hat Text for UI, Red Hat Mono only for macros and coordinates.

STORY: The visitor sees every atom named by its macro, drags atoms onto the sheet, connects them, watches each placed atom appear keyed (A, B, C…) in the index with its macro, and copies the LaTeX; if the flow changes after copying, the panel says so until they copy again.

FIRST VIEWPORT: 52px slate top bar (wordmark, flow summary, snap toggle, zoom −/%/+, shortcuts). Left 232px slate rail: Atoms list, chalk drawing plus name plus macro per row. Centre: white sheet filling the remaining space with a caption line above. Right 336px slate panel: "On the sheet" keyed index above, LaTeX block below with Copy LaTeX as the primary action at its foot, Clear sheet isolated beneath in pink outline.

FORM: Seminar Board, position 5 on the ordered grounded list; seed:0fa58d7e25f476bc. Raises: index of placed atoms keyed to the sheet (star atlas); stale state held until re-copy (gate board); selection traces connected edges while the rest recedes (transit); chalk hairlines not shadows and an isolated destructive action (developer console); two-value chrome, colour only for inks and state (datamatics). Signature move: atoms chalked with their macro names in the palette, and placed atoms keyed in yellow chalk between sheet and index.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
