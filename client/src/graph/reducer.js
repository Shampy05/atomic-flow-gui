/**
 * @fileoverview Reducer for the graph model. Every change to the sheet goes
 * through here, so undo, autosave and export all see the same state.
 */

import {
    emptyGraph, createEdge, isEmptyGraph, normaliseRect, clampApex,
    EDGE_DEFAULTS, LABEL_DEFAULTS, EXPANSION_DIRECTIONS,
} from "./model";
import { isAtomType, snapAtom, snapStep, GRID, VERTICAL_DUAL_ATOM, VERTICAL_DUAL_PORT, DEFAULT_HANDLES } from "./geometry";

const without = (list, id) => list.filter(item => item !== id);

/** A frame or expansion must have some width and height (world units). */
const isRect = (r) => [r.x1, r.y1, r.x2, r.y2].every(Number.isFinite) && r.x2 - r.x1 >= 1 && r.y2 - r.y1 >= 1;

const pick = (value, fallback) => (Number.isFinite(value) ? value : fallback);

const flipLabelPos = (pos) => (pos === "top" ? "bottom" : pos === "bottom" ? "top" : pos);

/**
 * Translates all selected movable items (atoms, frames, expansions, labels) by
 * `(dx, dy)` in one atomic reducer step. Edges move automatically with their atoms.
 */
const moveSelection = (graph, ids, dx, dy) => {
    if (!Number.isFinite(dx) || !Number.isFinite(dy) || (dx === 0 && dy === 0)) return graph;
    const atomSet = new Set(ids.atoms || []);
    const frameSet = new Set(ids.frames || []);
    const expSet = new Set(ids.expansions || []);
    const labelSet = new Set(ids.labels || []);
    let changed = false;

    const atoms = { ...graph.atoms };
    atomSet.forEach(id => {
        const atom = graph.atoms[id];
        if (!atom) return;
        atoms[id] = { ...atom, x: atom.x + dx, y: atom.y + dy };
        changed = true;
    });

    const frames = { ...(graph.frames || {}) };
    frameSet.forEach(id => {
        const f = frames[id];
        if (!f) return;
        frames[id] = { ...f, x1: f.x1 + dx, y1: f.y1 + dy, x2: f.x2 + dx, y2: f.y2 + dy };
        changed = true;
    });

    const expansions = { ...(graph.expansions || {}) };
    expSet.forEach(id => {
        const ex = expansions[id];
        if (!ex) return;
        expansions[id] = {
            ...ex,
            x1: ex.x1 + dx, y1: ex.y1 + dy,
            x2: ex.x2 + dx, y2: ex.y2 + dy,
            apexX: ex.apexX + dx,
        };
        changed = true;
    });

    const labels = { ...(graph.labels || {}) };
    labelSet.forEach(id => {
        const l = labels[id];
        if (!l) return;
        labels[id] = { ...l, x: l.x + dx, y: l.y + dy };
        changed = true;
    });

    return changed ? { ...graph, atoms, frames, expansions, labels } : graph;
};

/**
 * Removes every item in `items` (`[{ kind, id }]`) and any edges attached to
 * deleted atoms in one atomic reducer step.
 */
const removeSelection = (graph, items = []) => {
    if (!Array.isArray(items) || items.length === 0) return graph;
    const drop = { atom: new Set(), edge: new Set(), frame: new Set(), expansion: new Set(), label: new Set() };
    items.forEach(item => {
        if (item && drop[item.kind]) drop[item.kind].add(item.id);
    });

    let changed = false;
    const atoms = { ...graph.atoms };
    drop.atom.forEach(id => { if (atoms[id]) { delete atoms[id]; changed = true; } });

    const edges = {};
    Object.values(graph.edges).forEach(edge => {
        if (drop.edge.has(edge.id) || drop.atom.has(edge.from.atom) || drop.atom.has(edge.to.atom)) {
            changed = true;
        } else {
            edges[edge.id] = edge;
        }
    });

    const frames = { ...(graph.frames || {}) };
    drop.frame.forEach(id => { if (frames[id]) { delete frames[id]; changed = true; } });

    const expansions = { ...(graph.expansions || {}) };
    drop.expansion.forEach(id => { if (expansions[id]) { delete expansions[id]; changed = true; } });

    const labels = { ...(graph.labels || {}) };
    drop.label.forEach(id => { if (labels[id]) { delete labels[id]; changed = true; } });

    if (!changed) return graph;
    return {
        ...graph,
        atoms,
        edges,
        frames,
        expansions,
        labels,
        order: {
            atoms: graph.order.atoms.filter(id => atoms[id]),
            edges: graph.order.edges.filter(id => edges[id]),
            frames: (graph.order.frames || []).filter(id => frames[id]),
            expansions: (graph.order.expansions || []).filter(id => expansions[id]),
            labels: (graph.order.labels || []).filter(id => labels[id]),
        },
    };
};

/**
 * Duplicates every item in `items` (`[{ kind, id }]`), along with any edge
 * whose endpoints are both inside the duplicated atoms, shifting all clones by
 * `(dx, dy)` in one atomic reducer step. `idMap` supplies fresh ids keyed by
 * kind (`{ atom: { oldId: newId }, ... }`).
 */
const duplicateSelection = (graph, items = [], idMap = {}, dx = GRID, dy = GRID) => {
    if (!Array.isArray(items) || items.length === 0 || !Number.isFinite(dx) || !Number.isFinite(dy)) return graph;
    const pickSet = (kind) => new Set(items.filter(i => i && i.kind === kind).map(i => i.id));
    const uniqueId = (existing, suggested, base) => {
        if (suggested && !existing[suggested]) return suggested;
        let n = 1;
        while (existing[`${base}_copy_${n}`]) n += 1;
        return `${base}_copy_${n}`;
    };

    const srcAtoms = pickSet("atom");
    const srcFrames = pickSet("frame");
    const srcExps = pickSet("expansion");
    const srcLabels = pickSet("label");

    let changed = false;
    const atoms = { ...graph.atoms };
    const newAtomOrder = [];
    const clonedAtomId = {};
    (graph.order.atoms || []).forEach(id => {
        if (!srcAtoms.has(id) || !graph.atoms[id]) return;
        const a = graph.atoms[id];
        const nextId = uniqueId(atoms, (idMap.atom || {})[id], id);
        atoms[nextId] = { ...a, id: nextId, x: a.x + dx, y: a.y + dy };
        clonedAtomId[id] = nextId;
        newAtomOrder.push(nextId);
        changed = true;
    });

    const edges = { ...graph.edges };
    const newEdgeOrder = [];
    (graph.order.edges || []).forEach(id => {
        const edge = graph.edges[id];
        if (!edge) return;
        const fromId = clonedAtomId[edge.from.atom];
        const toId = clonedAtomId[edge.to.atom];
        if (!fromId || !toId) return;
        const nextId = uniqueId(edges, (idMap.edge || {})[id], id);
        edges[nextId] = {
            ...edge,
            id: nextId,
            from: { atom: fromId, port: edge.from.port },
            to: { atom: toId, port: edge.to.port },
            h1: { ...edge.h1 },
            h2: { ...edge.h2 },
        };
        newEdgeOrder.push(nextId);
        changed = true;
    });

    const frames = { ...(graph.frames || {}) };
    const newFrameOrder = [];
    (graph.order.frames || []).forEach(id => {
        if (!srcFrames.has(id) || !frames[id]) return;
        const f = frames[id];
        const nextId = uniqueId(frames, (idMap.frame || {})[id], id);
        frames[nextId] = { ...f, id: nextId, x1: f.x1 + dx, y1: f.y1 + dy, x2: f.x2 + dx, y2: f.y2 + dy };
        newFrameOrder.push(nextId);
        changed = true;
    });

    const expansions = { ...(graph.expansions || {}) };
    const newExpOrder = [];
    (graph.order.expansions || []).forEach(id => {
        if (!srcExps.has(id) || !expansions[id]) return;
        const ex = expansions[id];
        const nextId = uniqueId(expansions, (idMap.expansion || {})[id], id);
        expansions[nextId] = {
            ...ex,
            id: nextId,
            x1: ex.x1 + dx, y1: ex.y1 + dy,
            x2: ex.x2 + dx, y2: ex.y2 + dy,
            apexX: ex.apexX + dx,
        };
        newExpOrder.push(nextId);
        changed = true;
    });

    const labels = { ...(graph.labels || {}) };
    const newLabelOrder = [];
    (graph.order.labels || []).forEach(id => {
        if (!srcLabels.has(id) || !labels[id]) return;
        const l = labels[id];
        const nextId = uniqueId(labels, (idMap.label || {})[id], id);
        labels[nextId] = { ...l, id: nextId, x: l.x + dx, y: l.y + dy };
        newLabelOrder.push(nextId);
        changed = true;
    });

    if (!changed) return graph;
    return {
        ...graph,
        atoms,
        edges,
        frames,
        expansions,
        labels,
        order: {
            atoms: [...graph.order.atoms, ...newAtomOrder],
            edges: [...graph.order.edges, ...newEdgeOrder],
            frames: [...(graph.order.frames || []), ...newFrameOrder],
            expansions: [...(graph.order.expansions || []), ...newExpOrder],
            labels: [...(graph.order.labels || []), ...newLabelOrder],
        },
    };
};

/**
 * Flips a single atom (or expansion) vertically in place, mirrors a subset of
 * selected items (`ids`), or mirrors the whole sheet vertically.
 */
const flipVertical = (graph, targetId, targetItems) => {
    if (Array.isArray(targetItems) && targetItems.length > 1) {
        const atomIds = new Set(targetItems.filter(i => i.kind === "atom" && graph.atoms[i.id]).map(i => i.id));
        const frameIds = new Set(targetItems.filter(i => i.kind === "frame" && graph.frames[i.id]).map(i => i.id));
        const expIds = new Set(targetItems.filter(i => i.kind === "expansion" && (graph.expansions || {})[i.id]).map(i => i.id));
        const labelIds = new Set(targetItems.filter(i => i.kind === "label" && graph.labels[i.id]).map(i => i.id));

        const ys = [];
        const fullGrid = [...atomIds].map(id => graph.atoms[id]).filter(a => snapStep(a.type) === GRID);
        (fullGrid.length > 0 ? fullGrid : [...atomIds].map(id => graph.atoms[id])).forEach(a => ys.push(a.y));
        if (fullGrid.length === 0) {
            frameIds.forEach(id => ys.push(graph.frames[id].y1, graph.frames[id].y2));
            expIds.forEach(id => ys.push(graph.expansions[id].y1, graph.expansions[id].y2));
            labelIds.forEach(id => ys.push(graph.labels[id].y));
        }
        if (ys.length === 0) return graph;
        const sumY = Math.min(...ys) + Math.max(...ys);

        const atoms = { ...graph.atoms };
        atomIds.forEach(id => {
            const a = atoms[id];
            atoms[id] = { ...a, type: VERTICAL_DUAL_ATOM[a.type] || a.type, y: sumY - a.y };
        });
        const edges = { ...graph.edges };
        Object.values(graph.edges).forEach(edge => {
            const flipFrom = atomIds.has(edge.from.atom);
            const flipTo = atomIds.has(edge.to.atom);
            if (!flipFrom && !flipTo) return;
            edges[edge.id] = {
                ...edge,
                from: flipFrom ? { ...edge.from, port: VERTICAL_DUAL_PORT[edge.from.port] || edge.from.port } : edge.from,
                to: flipTo ? { ...edge.to, port: VERTICAL_DUAL_PORT[edge.to.port] || edge.to.port } : edge.to,
                labelPosition: flipFrom && flipTo ? flipLabelPos(edge.labelPosition || "auto") : (edge.labelPosition || "auto"),
            };
        });
        const frames = { ...(graph.frames || {}) };
        frameIds.forEach(id => {
            const f = frames[id];
            frames[id] = { ...f, y1: sumY - f.y2, y2: sumY - f.y1 };
        });
        const expansions = { ...(graph.expansions || {}) };
        expIds.forEach(id => {
            const ex = expansions[id];
            expansions[id] = { ...ex, y1: sumY - ex.y2, y2: sumY - ex.y1, direction: ex.direction === "up" ? "down" : "up" };
        });
        const labels = { ...(graph.labels || {}) };
        labelIds.forEach(id => {
            const l = labels[id];
            labels[id] = { ...l, y: sumY - l.y };
        });
        return { ...graph, atoms, edges, frames, expansions, labels };
    }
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
            if (action.props.straighten) {
                props.h1 = { ...DEFAULT_HANDLES.h1 };
                props.h2 = { ...DEFAULT_HANDLES.h2 };
            }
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

        case "moveSelection":
            return moveSelection(graph, action.ids || {}, action.dx, action.dy);

        case "removeSelection":
            return removeSelection(graph, action.items);

        case "duplicateSelection":
            return duplicateSelection(graph, action.items, action.idMap, action.dx, action.dy);

        case "flipVertical":
            return flipVertical(graph, action.id, action.items);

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
