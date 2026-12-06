/**
 * @fileoverview Autosave of the sheet in the browser. Saves are validated on
 * load; anything unreadable gives an empty sheet instead of a crash.
 */

import {
    emptyGraph, isEmptyGraph, normaliseRect, clampApex,
    GRAPH_VERSION, EDGE_DEFAULTS, EDGE_STYLES, EDGE_LABEL_POSITIONS, EXPANSION_DIRECTIONS,
} from "./model";
import {
    ATOM_GEOMETRY, DEFAULT_HANDLES, STRAIGHT_TOLERANCE,
    edgeEndpoints, handleToWorld, isAtomType, worldToPortHandle,
} from "./geometry";

/** localStorage key for the saved sheet. */
export const STORAGE_KEY = "atomic-builder:sheet:v1";

const isNum = (n) => typeof n === "number" && Number.isFinite(n);
const isHandle = (h) => h && isNum(h.t) && isNum(h.n);
const isEnd = (end, atoms) =>
    end && atoms[end.atom] && Object.prototype.hasOwnProperty.call(ATOM_GEOMETRY[atoms[end.atom].type].ports, end.port);

/**
 * Converts a version 1 edge's handles (chord frame, both measured from the
 * `from` end) to port-frame handles. Straight edges take the default handles,
 * so they leave their ports the way the legs point, as new edges do; bent
 * edges keep their shape.
 *
 * @param {Object} graph - with the edge's atoms already in place
 * @param {Object} edge - with chord-frame h1 and h2
 *
 * @returns {{h1:{t,n}, h2:{t,n}}}
 */
const fromChordHandles = (graph, edge) => {
    const straight = Math.abs(edge.h1.n) < STRAIGHT_TOLERANCE && Math.abs(edge.h2.n) < STRAIGHT_TOLERANCE;
    if (straight) return { h1: { ...DEFAULT_HANDLES.h1 }, h2: { ...DEFAULT_HANDLES.h2 } };
    const { p0, d0, p3, d3, span } = edgeEndpoints(graph, edge);
    return {
        h1: worldToPortHandle(handleToWorld(edge.h1, p0, p3), p0, d0, span),
        h2: worldToPortHandle(handleToWorld(edge.h2, p0, p3), p3, d3, span),
    };
};

/**
 * Checks a parsed save and rebuilds a clean graph from it. Atoms with unknown
 * types, edges whose atoms or ports are missing, and malformed frames and
 * labels are dropped. Saves from before frames and labels have none; version
 * 1 saves have their edge handles converted (fromChordHandles).
 *
 * @param {*} data - parsed JSON
 *
 * @returns {Object|null} a valid graph, or null if `data` isn't a save
 */
export const validateGraph = (data) => {
    if (!data || typeof data !== "object" || (data.version !== GRAPH_VERSION && data.version !== 1)) return null;
    if (!data.atoms || !data.edges || !data.order || !Array.isArray(data.order.atoms) || !Array.isArray(data.order.edges)) return null;

    const graph = emptyGraph();
    data.order.atoms.forEach(id => {
        const atom = data.atoms[id];
        if (!atom || atom.id !== id || !isAtomType(atom.type) || !isNum(atom.x) || !isNum(atom.y) || graph.atoms[id]) return;
        graph.atoms[id] = { id, type: atom.type, x: atom.x, y: atom.y };
        graph.order.atoms.push(id);
    });

    const used = new Set();
    data.order.edges.forEach(id => {
        const edge = data.edges[id];
        if (!edge || edge.id !== id || graph.edges[id]) return;
        if (!isEnd(edge.from, graph.atoms) || !isEnd(edge.to, graph.atoms) || edge.from.atom === edge.to.atom) return;
        if (!isHandle(edge.h1) || !isHandle(edge.h2)) return;
        const keys = [`${edge.from.atom}:${edge.from.port}`, `${edge.to.atom}:${edge.to.port}`];
        if (keys.some(key => used.has(key))) return;
        keys.forEach(key => used.add(key));

        const ends = { from: { atom: edge.from.atom, port: edge.from.port }, to: { atom: edge.to.atom, port: edge.to.port } };
        const { h1, h2 } = data.version === 1 ? fromChordHandles(graph, { ...ends, h1: edge.h1, h2: edge.h2 }) : edge;

        graph.edges[id] = {
            id,
            ...ends,
            h1: { t: h1.t, n: h1.n },
            h2: { t: h2.t, n: h2.n },
            color: typeof edge.color === "string" ? edge.color : EDGE_DEFAULTS.color,
            leftText: typeof edge.leftText === "string" ? edge.leftText : "",
            rightText: typeof edge.rightText === "string" ? edge.rightText : "",
            style: EDGE_STYLES.includes(edge.style) ? edge.style : "single",
            labelPosition: EDGE_LABEL_POSITIONS.includes(edge.labelPosition) ? edge.labelPosition : "auto",
        };
        graph.order.edges.push(id);
    });

    const frames = data.frames && typeof data.frames === "object" ? data.frames : {};
    const frameOrder = data.order.frames;
    (Array.isArray(frameOrder) ? frameOrder : []).forEach(id => {
        const frame = frames[id];
        if (!frame || frame.id !== id || graph.frames[id]) return;
        if (![frame.x1, frame.y1, frame.x2, frame.y2].every(isNum)) return;
        const rect = normaliseRect(frame);
        if (rect.x2 - rect.x1 < 1 || rect.y2 - rect.y1 < 1) return;
        graph.frames[id] = { id, ...rect, background: frame.background === true };
        graph.order.frames.push(id);
    });

    const expansions = data.expansions && typeof data.expansions === "object" ? data.expansions : {};
    const expOrder = data.order.expansions;
    (Array.isArray(expOrder) ? expOrder : []).forEach(id => {
        const exp = expansions[id];
        if (!exp || exp.id !== id || graph.expansions[id]) return;
        if (![exp.x1, exp.y1, exp.x2, exp.y2].every(isNum)) return;
        const rect = normaliseRect(exp);
        if (rect.x2 - rect.x1 < 1 || rect.y2 - rect.y1 < 1) return;
        const direction = EXPANSION_DIRECTIONS.includes(exp.direction) ? exp.direction : "down";
        graph.expansions[id] = { id, ...rect, apexX: clampApex(rect.x1, rect.x2, exp.apexX), direction };
        graph.order.expansions.push(id);
    });

    const labels = data.labels && typeof data.labels === "object" ? data.labels : {};
    const labelOrder = data.order.labels;
    (Array.isArray(labelOrder) ? labelOrder : []).forEach(id => {
        const label = labels[id];
        if (!label || label.id !== id || graph.labels[id] || !isNum(label.x) || !isNum(label.y)) return;
        graph.labels[id] = {
            id, x: label.x, y: label.y,
            text: typeof label.text === "string" ? label.text : "",
            side: label.side === "right" ? "right" : "left",
        };
        graph.order.labels.push(id);
    });

    return graph;
};

/**
 * Serialises a graph as formatted JSON for saving to a `.json` file.
 *
 * @param {Object} graph
 * @returns {string}
 */
export const serializeGraph = (graph) => JSON.stringify(graph, null, 2);

/**
 * Parses and validates JSON text from a `.json` sheet file. Returns `null`
 * if the text isn't valid JSON or doesn't match the Atomic Builder schema.
 *
 * @param {string} raw
 * @returns {Object|null}
 */
export const parseGraph = (raw) => {
    try {
        return validateGraph(JSON.parse(raw));
    } catch (err) {
        return null;
    }
};

/**
 * Reads the saved sheet.
 *
 * @param {Storage} [storage] - defaults to window.localStorage
 *
 * @returns {Object} the saved graph, or an empty one
 */
export const loadGraph = (storage) => {
    try {
        const store = storage || window.localStorage;
        const raw = store.getItem(STORAGE_KEY);
        if (!raw) return emptyGraph();
        return validateGraph(JSON.parse(raw)) || emptyGraph();
    } catch (err) {
        return emptyGraph();
    }
};

/**
 * Writes the sheet. Failures (private mode, full storage) are ignored: the
 * sheet keeps working, it just isn't restored on reload.
 *
 * @param {Object} graph
 * @param {Storage} [storage] - defaults to window.localStorage
 */
export const saveGraph = (graph, storage) => {
    try {
        const store = storage || window.localStorage;
        if (isEmptyGraph(graph)) {
            store.removeItem(STORAGE_KEY);
        } else {
            store.setItem(STORAGE_KEY, JSON.stringify(graph));
        }
    } catch (err) {
        // Storage unavailable: nothing to do.
    }
};
