/**
 * @fileoverview Reducer for the graph model. Every change to the sheet goes
 * through here, so undo, autosave and export all see the same state.
 */

import {
    emptyGraph, createEdge, isEmptyGraph, normaliseRect, clampApex,
    EDGE_DEFAULTS, LABEL_DEFAULTS, EXPANSION_DIRECTIONS,
} from "./model";
import { isAtomType, snapAtom, snapStep, GRID, VERTICAL_DUAL_ATOM, VERTICAL_DUAL_PORT } from "./geometry";

const without = (list, id) => list.filter(item => item !== id);

/** A frame or expansion must have some width and height (world units). */
const isRect = (r) => [r.x1, r.y1, r.x2, r.y2].every(Number.isFinite) && r.x2 - r.x1 >= 1 && r.y2 - r.y1 >= 1;

const pick = (value, fallback) => (Number.isFinite(value) ? value : fallback);

const flipLabelPos = (pos) => (pos === "top" ? "bottom" : pos === "bottom" ? "top" : pos);

/**
 * Flips a single atom (or expansion) vertically in place, or mirrors the whole
 * sheet vertically (swapping up/down duals, ports, vertical segment labels,
 * frames, expansions, and labels) while keeping grid alignment intact.
 */
const flipVertical = (graph, targetId) => {
    if (targetId) {
        const atom = graph.atoms[targetId];
        if (atom) {
            const dualType = VERTICAL_DUAL_ATOM[atom.type] || atom.type;
            let edgesChanged = false;
            const edges = { ...graph.edges };
            Object.values(graph.edges).forEach(edge => {
                let next = edge;
                if (edge.from.atom === targetId) {
                    const p = VERTICAL_DUAL_PORT[edge.from.port] || edge.from.port;
                    if (p !== edge.from.port) next = { ...next, from: { ...next.from, port: p } };
                }
                if (edge.to.atom === targetId) {
                    const p = VERTICAL_DUAL_PORT[edge.to.port] || edge.to.port;
                    if (p !== edge.to.port) next = { ...next, to: { ...next.to, port: p } };
                }
                if (next !== edge) {
                    edges[edge.id] = next;
                    edgesChanged = true;
                }
            });
            if (dualType === atom.type && !edgesChanged) return graph;
            return {
                ...graph,
                atoms: dualType === atom.type ? graph.atoms : { ...graph.atoms, [targetId]: { ...atom, type: dualType } },
                edges: edgesChanged ? edges : graph.edges,
            };
        }

        const exp = (graph.expansions || {})[targetId];
        if (exp) {
            const direction = exp.direction === "up" ? "down" : "up";
            return { ...graph, expansions: { ...graph.expansions, [targetId]: { ...exp, direction } } };
        }
        return graph;
    }

    if (isEmptyGraph(graph)) return graph;

    // Pivot around the bounding box of full-grid atoms (so grid-snapped atoms
    // stay on grid points), falling back to all placed items.
    const ys = [];
    const fullGrid = Object.values(graph.atoms).filter(a => snapStep(a.type) === GRID);
    (fullGrid.length > 0 ? fullGrid : Object.values(graph.atoms)).forEach(a => ys.push(a.y));
    if (fullGrid.length === 0) {
        Object.values(graph.frames || {}).forEach(f => ys.push(f.y1, f.y2));
        Object.values(graph.expansions || {}).forEach(ex => ys.push(ex.y1, ex.y2));
        Object.values(graph.labels || {}).forEach(l => ys.push(l.y));
    }
    const sumY = ys.length > 0 ? Math.min(...ys) + Math.max(...ys) : 0;

    const atoms = {};
    Object.values(graph.atoms).forEach(atom => {
        atoms[atom.id] = {
            ...atom,
            type: VERTICAL_DUAL_ATOM[atom.type] || atom.type,
            y: sumY - atom.y,
        };
    });

    const edges = {};
    Object.values(graph.edges).forEach(edge => {
        edges[edge.id] = {
            ...edge,
            from: { ...edge.from, port: VERTICAL_DUAL_PORT[edge.from.port] || edge.from.port },
            to: { ...edge.to, port: VERTICAL_DUAL_PORT[edge.to.port] || edge.to.port },
            labelPosition: flipLabelPos(edge.labelPosition || "auto"),
        };
    });

    const frames = {};
    Object.values(graph.frames || {}).forEach(f => {
        frames[f.id] = { ...f, y1: sumY - f.y2, y2: sumY - f.y1 };
    });

    const expansions = {};
    Object.values(graph.expansions || {}).forEach(ex => {
        expansions[ex.id] = {
            ...ex,
            y1: sumY - ex.y2,
            y2: sumY - ex.y1,
            direction: ex.direction === "up" ? "down" : "up",
        };
    });

    const labels = {};
    Object.values(graph.labels || {}).forEach(l => {
        labels[l.id] = { ...l, y: sumY - l.y };
    });

    return { ...graph, atoms, edges, frames, expansions, labels };
};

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
 * - alignAll — snap every atom to its nearest grid point (half square for a marker)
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

        case "addExpansion": {
            const { id } = action;
            const rect = normaliseRect(action);
            if ((graph.expansions || {})[id] || !isRect(rect)) return graph;
            const direction = EXPANSION_DIRECTIONS.includes(action.direction) ? action.direction : "down";
            const expansion = { id, ...rect, apexX: clampApex(rect.x1, rect.x2, action.apexX), direction };
            return {
                ...graph,
                expansions: { ...(graph.expansions || {}), [id]: expansion },
                order: { ...graph.order, expansions: [...(graph.order.expansions || []), id] },
            };
        }

        case "setExpansion": {
            const exp = (graph.expansions || {})[action.id];
            if (!exp) return graph;
            const rect = normaliseRect({
                x1: pick(action.x1, exp.x1), y1: pick(action.y1, exp.y1),
                x2: pick(action.x2, exp.x2), y2: pick(action.y2, exp.y2),
            });
            if (!isRect(rect)) return graph;
            const direction = action.direction === undefined
                ? exp.direction
                : (EXPANSION_DIRECTIONS.includes(action.direction) ? action.direction : exp.direction);
            const apexX = clampApex(rect.x1, rect.x2, action.apexX !== undefined ? action.apexX : exp.apexX);
            const next = { ...exp, ...rect, apexX, direction };
            if (["x1", "y1", "x2", "y2", "apexX", "direction"].every(key => next[key] === exp[key])) return graph;
            return { ...graph, expansions: { ...graph.expansions, [exp.id]: next } };
        }

        case "removeExpansion": {
            if (!(graph.expansions || {})[action.id]) return graph;
            const expansions = { ...graph.expansions };
            delete expansions[action.id];
            return {
                ...graph,
                expansions,
                order: { ...graph.order, expansions: without(graph.order.expansions || [], action.id) },
            };
        }

        case "flipVertical":
            return flipVertical(graph, action.id);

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
                const s = snapAtom(atom.type, atom);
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
