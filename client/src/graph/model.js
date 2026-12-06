/**
 * @fileoverview The graph model: plain, JSON-serialisable data describing the
 * sheet. Positions of edge ends are never stored; they are derived from the
 * atoms (see geometry.js), so moving an atom can't leave an edge behind.
 *
 * graph = {
 *   version: 1,
 *   atoms: { [id]: { id, type, x, y } },   // (x, y) = atom centre, world units
 *   edges: { [id]: {
 *       id,
 *       from: { atom, port }, to: { atom, port },
 *       h1: { t, n }, h2: { t, n },        // tangent handles in the chord frame
 *       color, leftText, rightText,
 *       style: 'single' | 'double',
 *   } },
 *   frames: { [id]: { id, x1, y1, x2, y2,  // corners, world units, x1 < x2, y1 < y2
 *       background: boolean } },           // shaded (\affrb) or outline (\affr)
 *   labels: { [id]: { id, x, y,            // the point the text sits beside
 *       text, side: 'left' | 'right' } },  // \afll / \aflr
 *   order: { atoms, edges, frames, labels }, // arrays of ids: key letters and export order
 * }
 *
 * Frames and labels are free marks: they don't attach to atoms and are
 * exported as their own macros.
 */

import { STRAIGHT_HANDLES } from "./geometry";

/** Schema version written to saves. */
export const GRAPH_VERSION = 1;

/** @returns {Object} an empty sheet */
export const emptyGraph = () => ({
    version: GRAPH_VERSION,
    atoms: {},
    edges: {},
    frames: {},
    labels: {},
    order: { atoms: [], edges: [], frames: [], labels: [] },
});

/** Whether a sheet has nothing on it. */
export const isEmptyGraph = (graph) =>
    graph.order.atoms.length === 0 && graph.order.edges.length === 0
    && (graph.order.frames || []).length === 0 && (graph.order.labels || []).length === 0;

/**
 * A frame's corners in order (x1 < x2, y1 < y2), from any two opposite corners.
 *
 * @returns {{x1:number, y1:number, x2:number, y2:number}}
 */
export const normaliseRect = ({ x1, y1, x2, y2 }) => ({
    x1: Math.min(x1, x2), y1: Math.min(y1, y2), x2: Math.max(x1, x2), y2: Math.max(y1, y2),
});

/** Default properties of a new label. */
export const LABEL_DEFAULTS = { text: "", side: "left" };

/** Default properties of a new edge. */
export const EDGE_DEFAULTS = {
    color: "black",
    leftText: "",
    rightText: "",
    style: "single",
};

/**
 * Builds a new edge between two ports, straight by default.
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
    h1: { ...STRAIGHT_HANDLES.h1 },
    h2: { ...STRAIGHT_HANDLES.h2 },
    ...EDGE_DEFAULTS,
});
