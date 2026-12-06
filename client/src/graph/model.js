/**
 * @fileoverview The graph model: plain, JSON-serialisable data describing the
 * sheet. Positions of edge ends are never stored; they are derived from the
 * atoms (see geometry.js), so moving an atom can't leave an edge behind.
 *
 * graph = {
 *   version: 2,
 *   atoms: { [id]: { id, type, x, y } },   // (x, y) = atom centre, world units
 *   edges: { [id]: {
 *       id,
 *       from: { atom, port }, to: { atom, port },
 *       h1: { t, n }, h2: { t, n },        // tangent handles, each in its own port's frame (geometry.js)
 *       color, leftText, rightText,
 *       style: 'single' | 'double' | 'dotted', // dotted exports as an \ellipse arc
 *   } },
 *   frames: { [id]: { id, x1, y1, x2, y2,  // corners, world units, x1 < x2, y1 < y2
 *       background: boolean } },           // shaded (\affrb) or outline (\affr)
 *   expansions: { [id]: { id, x1, y1, x2, y2, // box corners, x1 < x2, y1 < y2
 *       apexX: number,                     // apex x coordinate, clamped to [x1, x2]
 *       direction: 'down' | 'up' } },      // \afexpd (apex top) or \afexpu (apex bottom)
 *   labels: { [id]: { id, x, y,            // the point the text sits beside
 *       text, side: 'left' | 'right' } },  // \afll / \aflr
 *   order: { atoms, edges, frames, expansions, labels }, // arrays of ids: key letters and export order
 * }
 *
 * Frames, expansions and labels are free marks: they don't attach to atoms
 * and are exported as their own macros.
 */

import { DEFAULT_HANDLES } from "./geometry";

/**
 * Schema version written to saves. Version 1 stored edge handles in the
 * chord frame; persistence.js converts those on load.
 */
export const GRAPH_VERSION = 2;

/** @returns {Object} an empty sheet */
export const emptyGraph = () => ({
    version: GRAPH_VERSION,
    atoms: {},
    edges: {},
    frames: {},
    expansions: {},
    labels: {},
    order: { atoms: [], edges: [], frames: [], expansions: [], labels: [] },
});

/** Whether a sheet has nothing on it. */
export const isEmptyGraph = (graph) =>
    graph.order.atoms.length === 0 && graph.order.edges.length === 0
    && (graph.order.frames || []).length === 0
    && (graph.order.expansions || []).length === 0
    && (graph.order.labels || []).length === 0;

/**
 * A frame's corners in order (x1 < x2, y1 < y2), from any two opposite corners.
 *
 * @returns {{x1:number, y1:number, x2:number, y2:number}}
 */
export const normaliseRect = ({ x1, y1, x2, y2 }) => ({
    x1: Math.min(x1, x2), y1: Math.min(y1, y2), x2: Math.max(x1, x2), y2: Math.max(y1, y2),
});

/**
 * Clamps an expansion triangle's apex x-coordinate inside [x1, x2] so its
 * exported bounding box stays centred on ((x1 + x2) / 2, (y1 + y2) / 2).
 *
 * @param {number} x1
 * @param {number} x2
 * @param {number} [apexX]
 * @returns {number}
 */
export const clampApex = (x1, x2, apexX) => {
    const mid = (x1 + x2) / 2;
    if (!Number.isFinite(apexX)) return mid;
    return Math.min(x2, Math.max(x1, apexX));
};

/** Default properties of a new label. */
export const LABEL_DEFAULTS = { text: "", side: "left" };

/** Expansion triangle directions: 'down' = \afexpd (apex top), 'up' = \afexpu (apex bottom). */
export const EXPANSION_DIRECTIONS = ["down", "up"];

/** Edge line styles. A dotted edge exports as a dotted half ellipse (\ellipse_{.}). */
export const EDGE_STYLES = ["single", "double", "dotted"];

/** Where a vertical segment prints its labels: auto (atom stub, or \afvd on stubless ends), top (\afvd), or bottom (\afvu). */
export const EDGE_LABEL_POSITIONS = ["auto", "top", "bottom"];

/** Default properties of a new edge. */
export const EDGE_DEFAULTS = {
    color: "black",
    leftText: "",
    rightText: "",
    style: "single",
    labelPosition: "auto",
};

/**
 * Builds a new edge between two ports. By default it leaves each port the way
 * the port's leg points.
 *
 * @param {string} id
 * @param {{atom:string, port:string}} from
 * @param {{atom:string, port:string}} to
 *
 * @returns {Object} the edge
 */
export const createEdge = (id, from, to) => ({
    id,
    from: { atom: from.atom, port: from.port },
    to: { atom: to.atom, port: to.port },
    h1: { ...DEFAULT_HANDLES.h1 },
    h2: { ...DEFAULT_HANDLES.h2 },
    ...EDGE_DEFAULTS,
});
