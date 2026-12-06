/**
 * @fileoverview Reducer for the graph model. Every change to the sheet goes
 * through here, so undo, autosave and export all see the same state.
 */

import { emptyGraph, createEdge, isEmptyGraph, normaliseRect, EDGE_DEFAULTS, LABEL_DEFAULTS } from "./model";
import { isAtomType, snap } from "./geometry";

const without = (list, id) => list.filter(item => item !== id);

/** A frame must have some width and height (world units). */
const isRect = (r) => [r.x1, r.y1, r.x2, r.y2].every(Number.isFinite) && r.x2 - r.x1 >= 1 && r.y2 - r.y1 >= 1;

const pick = (value, fallback) => (Number.isFinite(value) ? value : fallback);

/**
 * @function graphReducer
 *
 * Actions:
 * - addAtom { id, atomType, x, y }
 * - moveAtom { id, x, y }
 * - removeAtom { id } — also removes its edges
 * - addEdge { id, from, to }
 * - removeEdge { id }
 * - setEdgeHandle { id, which: 'h1'|'h2', value: {t, n} }
 * - setEdgeProps { id, props: { color?, leftText?, rightText?, style? } }
 * - addFrame { id, x1, y1, x2, y2, background? } — any two opposite corners
 * - setFrame { id, x1?, y1?, x2?, y2?, background? }
 * - removeFrame { id }
 * - addLabel { id, x, y, text?, side? }
 * - setLabel { id, x?, y?, text?, side? }
 * - removeLabel { id }
 * - alignAll — snap every atom to its nearest grid point
 * - clear
 * - load { graph }
 *
 * @param {Object} graph
 * @param {Object} action
 *
 * @returns {Object} the next graph (the same object when nothing changed)
 */
export const graphReducer = (graph, action) => {
    switch (action.type) {
        case "addAtom": {
            if (!isAtomType(action.atomType) || graph.atoms[action.id]) return graph;
            const atom = { id: action.id, type: action.atomType, x: action.x, y: action.y };
            return {
                ...graph,
                atoms: { ...graph.atoms, [atom.id]: atom },
                order: { ...graph.order, atoms: [...graph.order.atoms, atom.id] },
            };
        }

        case "moveAtom": {
            const atom = graph.atoms[action.id];
            if (!atom || (atom.x === action.x && atom.y === action.y)) return graph;
            return { ...graph, atoms: { ...graph.atoms, [atom.id]: { ...atom, x: action.x, y: action.y } } };
        }

        case "removeAtom": {
            if (!graph.atoms[action.id]) return graph;
            const atoms = { ...graph.atoms };
            delete atoms[action.id];
            const edges = {};
            Object.values(graph.edges).forEach(edge => {
                if (edge.from.atom !== action.id && edge.to.atom !== action.id) edges[edge.id] = edge;
            });
            return {
                ...graph,
                atoms,
                edges,
                order: {
                    ...graph.order,
                    atoms: without(graph.order.atoms, action.id),
                    edges: graph.order.edges.filter(id => edges[id]),
                },
            };
        }

        case "addEdge": {
            const { id, from, to } = action;
            if (graph.edges[id] || !graph.atoms[from.atom] || !graph.atoms[to.atom] || from.atom === to.atom) return graph;
            const edge = createEdge(id, from, to);
            return {
                ...graph,
                edges: { ...graph.edges, [id]: edge },
                order: { ...graph.order, edges: [...graph.order.edges, id] },
            };
        }

        case "removeEdge": {
            if (!graph.edges[action.id]) return graph;
            const edges = { ...graph.edges };
            delete edges[action.id];
            return { ...graph, edges, order: { ...graph.order, edges: without(graph.order.edges, action.id) } };
        }

        case "setEdgeHandle": {
            const edge = graph.edges[action.id];
            if (!edge || (action.which !== "h1" && action.which !== "h2")) return graph;
            const { t, n } = action.value;
            if (!Number.isFinite(t) || !Number.isFinite(n)) return graph;
            return { ...graph, edges: { ...graph.edges, [edge.id]: { ...edge, [action.which]: { t, n } } } };
        }

        case "setEdgeProps": {
            const edge = graph.edges[action.id];
            if (!edge) return graph;
            const props = {};
            Object.keys(EDGE_DEFAULTS).forEach(key => {
                if (action.props[key] !== undefined) props[key] = action.props[key];
            });
            return { ...graph, edges: { ...graph.edges, [edge.id]: { ...edge, ...props } } };
        }

        case "addFrame": {
            const { id } = action;
            const rect = normaliseRect(action);
            if (graph.frames[id] || !isRect(rect)) return graph;
            const frame = { id, ...rect, background: !!action.background };
            return {
                ...graph,
                frames: { ...graph.frames, [id]: frame },
                order: { ...graph.order, frames: [...graph.order.frames, id] },
            };
        }

        case "setFrame": {
            const frame = graph.frames[action.id];
            if (!frame) return graph;
            const rect = normaliseRect({
                x1: pick(action.x1, frame.x1), y1: pick(action.y1, frame.y1),
                x2: pick(action.x2, frame.x2), y2: pick(action.y2, frame.y2),
            });
            if (!isRect(rect)) return graph;
            const next = { ...frame, ...rect, background: action.background === undefined ? frame.background : !!action.background };
            if (["x1", "y1", "x2", "y2", "background"].every(key => next[key] === frame[key])) return graph;
            return { ...graph, frames: { ...graph.frames, [frame.id]: next } };
        }

        case "removeFrame": {
            if (!graph.frames[action.id]) return graph;
            const frames = { ...graph.frames };
            delete frames[action.id];
            return { ...graph, frames, order: { ...graph.order, frames: without(graph.order.frames, action.id) } };
        }

        case "addLabel": {
            const { id, x, y } = action;
            if (graph.labels[id] || !Number.isFinite(x) || !Number.isFinite(y)) return graph;
            const label = {
                id, x, y,
                text: typeof action.text === "string" ? action.text : LABEL_DEFAULTS.text,
                side: action.side === "right" ? "right" : LABEL_DEFAULTS.side,
            };
            return {
                ...graph,
                labels: { ...graph.labels, [id]: label },
                order: { ...graph.order, labels: [...graph.order.labels, id] },
            };
        }

        case "setLabel": {
            const label = graph.labels[action.id];
            if (!label) return graph;
            const next = {
                ...label,
                x: Number.isFinite(action.x) ? action.x : label.x,
                y: Number.isFinite(action.y) ? action.y : label.y,
                text: typeof action.text === "string" ? action.text : label.text,
                side: action.side === "left" || action.side === "right" ? action.side : label.side,
            };
            if (["x", "y", "text", "side"].every(key => next[key] === label[key])) return graph;
            return { ...graph, labels: { ...graph.labels, [label.id]: next } };
        }

        case "removeLabel": {
            if (!graph.labels[action.id]) return graph;
            const labels = { ...graph.labels };
            delete labels[action.id];
            return { ...graph, labels, order: { ...graph.order, labels: without(graph.order.labels, action.id) } };
        }

        case "alignAll": {
            let changed = false;
            const atoms = {};
            Object.values(graph.atoms).forEach(atom => {
                const s = snap(atom);
                if (s.x !== atom.x || s.y !== atom.y) changed = true;
                atoms[atom.id] = { ...atom, ...s };
            });
            return changed ? { ...graph, atoms } : graph;
        }

        case "clear":
            return isEmptyGraph(graph) ? graph : emptyGraph();

        case "load":
            return action.graph;

        default:
            return graph;
    }
};
