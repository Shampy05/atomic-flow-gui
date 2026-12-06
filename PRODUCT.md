# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Proof-theory researchers working in deep inference** who need atomic-flow diagrams in LaTeX papers, slides and talks. Their job is to get a correct figure into a document without hand-writing and hand-positioning atomic-flow macros.
- **Students learning deep inference**, who use the tool to sketch flows and build intuition for how the atoms connect, not only to typeset them.

Both groups know the notation. They do not need the mathematics explained, but students benefit when the editor makes the structure of a flow legible.

## Product Purpose

Atomic Builder (repo: `atomic-flow-gui`) is a visual editor for atomic flows. Users place flow atoms on a grid canvas, connect them with edges, and export LaTeX they paste into their document. It exists because writing atomic-flow macros by hand is slow and error-prone.

Success: a researcher builds the flow they have in mind, exports it, and the LaTeX compiles and renders the same flow with no manual fixing.

## Positioning

Atomic Builder edits the notation itself, not generic diagrams. Its palette is the set of atomic-flow atoms, and its output is the macros the field already typesets with. A general diagram or TikZ editor can't produce that output directly.

## Operating Context

- Used on desktop browsers alongside a LaTeX editor (local TeX install or an online editor). The loop is: build the flow, export, paste into a `.tex` file, compile, check.
- Building a flow is a direct-manipulation task: drag atoms from the sidebar, position them on the grid, draw and bend edges, set edge properties, then export.
- Deployed publicly on Vercel at https://atomicbuilder.vercel.app/.

## Capabilities and Constraints

**Current capabilities (from the code):**
- Atom palette in a sidebar: upward/downward triangles (hollow and filled), upward/downward curved lines, filled circle. Edge shapes also include left/right bulges, S-curves and inverted S-curves.
- Grid canvas with snap-to-grid, zoom in and zoom out.
- Edges with control points (straight or curved). A properties dialog sets edge colour (black, yellow, red, green), left and right text labels, and single or double line style.
- Delete/Backspace removes the selected atom.
- Export builds LaTeX (e.g. `\afwu`, `\afcu`, `\afau`, `\afadn` and their variants, mapped in `client/src/latexMapping/latexMapping.js`) and copies it to the clipboard.

**Constraints:**
- Export output must compile unchanged against a specific atomic-flows LaTeX macro package. Correctness of the exported LaTeX outranks every visual or convenience concern.
- Client-only React app (Create React App, MUI, D3, react-dnd, Redux Toolkit). The `server/` Express/Mongo app is an empty stub that the client does not call.

**Status:** actively developed. Future work is expected to extend atoms, export and usability.

**Open / undecided:**
- The name and version of the target macro package is not recorded here. Confirm it before changing export mappings.
- No save/load or persistence (a localStorage attempt is commented out in `client/src/scenes/layout/index.jsx`), and no undo.
- The Help and Settings buttons in the navbar have no behaviour yet.
- The light/dark mode toggle exists in state, but the theme currently only defines a light palette.

## Brand Commitments

- Product name: **Atomic Builder**. The repository is `atomic-flow-gui`. The browser tab title is still the Create React App default ("React App").
- No logo, voice guide or other brand assets exist in the repo.

## Evidence on Hand

- Live deployment: https://atomicbuilder.vercel.app/
- LaTeX macro mappings for every supported atom variant: `client/src/latexMapping/latexMapping.js`, `client/src/latexExportLogic.js`
- Generated JSDoc code documentation: `client/docs/`
- None of the following exist, so future work must not fabricate them: testimonials, user counts, publications citing the tool, institutional endorsements, example flows or sample `.tex` output.

## Product Principles

1. **The export is the product.** A beautiful canvas that emits LaTeX needing repair has failed; every change protects compile-and-match correctness.
2. **Speak the notation.** Atoms, edges and labels use the field's own forms and terms; no generic diagramming vocabulary or decoration standing in for meaning.
3. **Direct manipulation over forms.** Users think spatially about flows; placing, connecting and bending should happen on the canvas, with dialogs only for properties that have no spatial form.
4. **Legible to learners, fast for experts.** The structure of a flow should be readable on the canvas for students without slowing down researchers who already know what they want to draw.
