/**
 * @fileoverview Autosave of the sheet in the browser. Saves are validated on
 * load; anything unreadable gives an empty sheet instead of a crash.
 */

import { emptyGraph, isEmptyGraph, normaliseRect, GRAPH_VERSION, EDGE_DEFAULTS } from "./model";
import { ATOM_GEOMETRY, isAtomType } from "./geometry";

/** localStorage key for the saved sheet. */
export const STORAGE_KEY = "atomic-builder:sheet:v1";

const isNum = (n) => typeof n === "number" && Number.isFinite(n);
const isHandle = (h) => h && isNum(h.t) && isNum(h.n);
const isEnd = (end, atoms) =>
    end && atoms[end.atom] && Object.prototype.hasOwnProperty.call(ATOM_GEOMETRY[atoms[end.atom].type].ports, end.port);

/**
 * Checks a parsed save and rebuilds a clean graph from it. Atoms with unknown
 * types, edges whose atoms or ports are missing, and malformed frames and
 * labels are dropped. Saves from before frames and labels have none.
 *
 * @param {*} data - parsed JSON
 *
 * @returns {Object|null} a valid graph, or null if `data` isn't a save
 */
export const validateGraph = (data) => {
    if (!data || typeof data !== "object" || data.version !== GRAPH_VERSION) return null;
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

        graph.edges[id] = {
            id,
            from: { atom: edge.from.atom, port: edge.from.port },
            to: { atom: edge.to.atom, port: edge.to.port },
            h1: { t: edge.h1.t, n: edge.h1.n },
            h2: { t: edge.h2.t, n: edge.h2.n },
            color: typeof edge.color === "string" ? edge.color : EDGE_DEFAULTS.color,
            leftText: typeof edge.leftText === "string" ? edge.leftText : "",
            rightText: typeof edge.rightText === "string" ? edge.rightText : "",
            style: edge.style === "double" ? "double" : "single",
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
