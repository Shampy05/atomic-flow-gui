# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Atomic Builder: a client-only React (Create React App) web app where researchers place atomic-flow atoms on a grid canvas, connect them with edges, and export LaTeX (`\afwu`, `\afcu`, ... macros) to the clipboard. Deployed on Vercel. The old `server/` directory has been deleted; everything lives in `client/`. `PRODUCT.md` and `DESIGN.md` (plus `.impeccable/`) hold product and design-system context for UI work.

## Commands

All run from `client/`:

- `npm install` / `npm start` (dev server) / `npm run build`
- `CI=true npm test` (react-scripts / Jest; suites live in `src/graph/*.test.js` and `src/latexExportLogic.test.js`)
- Docs are JSDoc-generated into `client/docs/` (config in `client/jsdoc.json`); code is heavily JSDoc-commented, so keep that style.

`client/jsconfig.json` enables absolute imports from `src/` (e.g. `import Navbar from "components/Navbar"`), alongside relative imports.

## Architecture

- **Graph model (`src/graph/`)** is the single source of truth, pure and unit-tested:
  - `model.js`: the JSON shape. Atoms `{id, type, x, y}` (centre, world px, origin = grid origin, y down). Edges `{from:{atom,port}, to:{atom,port}, h1, h2, color, leftText, rightText, style}`. Edge endpoints are **never stored**; they come from atom + port. `h1`/`h2` are cubic tangent handles in the chord frame (`t` along, `n` perpendicular, fractions of chord length), so curves keep their shape when atoms move. Frames `{x1,y1,x2,y2, background}` and labels `{x, y, text, side}` are free marks (not attached to atoms), snapped to quarter squares (`snapMark`); `order` lists ids for all four collections. Old saves without frames/labels still load.
  - `geometry.js`: `ATOM_GEOMETRY` (each atom's drawing and named ports in a 50×50 local box; port names are the `NODE_TYPES` that `shapeLogic` reads), `GRID = 100`, `ATOM_SIZE`, Bézier helpers, `nearestPort`, `snap`/`toGrid`, `classifyCurvature`.
  - `reducer.js` holds all graph actions. `history.js` adds undo/redo: drags dispatch `transient: true`, then one `commit`. `persistence.js` autosaves to localStorage and validates on load.
  - `toExportModel.js` adapts the graph to the `SVGs`/`lines` shape `latexExportLogic` expects, in `\af` coordinates.
- **`scenes/layout/index.jsx`** owns the history reducer, selection (`{kind:'atom'|'edge', id}`), view (`zoom`, `pan`), the edge dialog and the keyboard shortcuts. Redux (`state/index.js`) only holds the light/dark `mode`; MUI theme is in `theme.js`.
- **`scenes/canvas`** is one SVG in world coordinates (viewBox from zoom and pan). It renders `components/Sheet/*` (`GridLayer`, `EdgeView` + `EdgeHandles`, `AtomView`), and React owns all the DOM (no D3 mutation). Every pointer gesture (move atom, draw edge port→port, bend handle, pan, draw/move/resize frame, move label) is one state machine in `components/Sheet/useSheetPointer.js`. Palette drops use react-dnd's `useDrop` (type `"svg"`). The palette glyphs are separate, in `components/Glyphs.jsx`.

### LaTeX export pipeline (the core logic)

`latexExportLogic.js` (`exportToLatex`, `latexEntries`) walks the atoms, finds connected lines via `utils/latexUtilities.js` (`getLineDetails`, `doesLineConnectToSVG`, line-type adjustment), and picks macros from `latexMapping/latexMapping.js` (one `LATEX_MAP_*` table per shape type). Coordinates are exported in `\af` units, 4 across and 8 up per grid square (`EXPORT_UNITS` in `graph/toExportModel.js`), from the grid origin. Atoms count every attached edge and draw its stubs; each edge then exports one macro (`buildEdgeMacro`) bridging its two stub ends (`STUB_ENDS`): `\afv` when they're one above the other, a jump (`\afjl`/`\afjr`) when they're offset or the edge is an S, a curl (`\afcl`/`\afcr`) when it bulges, and nothing when the stubs already meet. Two jumps with the same centre and size that cross merge into one `\afcx` (both edges drawn straight) or `\afex`. Couplings and interactions with both legs connected are widened so their legs reach the far stubs (`legWidths` in `toExportModel.js`): the `x` variant with an `{m}{n}` ratio after the labels, or for couplings `X` (long legs) when both far stubs are at least a row away. xy-pic centres an `X` macro on its whole box, so `X` atoms are placed `LONG_CENTRE_OFFSET` (2.0675) towards their legs. Both atoms an edge joins draw a stub of it, but only the lower one (`labelledEnd`) prints its labels; labels longer than one letter or digit are braced (`labelArg`). Macro names per variant are in `MACRO_NAMES` in `latexExportLogic.js`. Export order is frames (`\affr`/`\affrb`, so a shaded frame sits behind what it holds), atoms, edge macros, then labels (`\afll`/`\aflr`; empty ones are skipped). `shapeLogic/*` (registered in `shapeLogic/index.js` as `SVG_VARIATION_LOGIC`) decides, per shape type, which macro variant applies from the connected-line configuration. Adding or changing an atom usually touches: `ATOM_GEOMETRY` in `graph/geometry.js`, `STUB_ENDS` in `graph/toExportModel.js`, `ATOMS` in `constants/atoms.js`, `AtomGlyph` in `components/Glyphs.jsx`, a `shapeLogic` file, and `latexMapping`.
