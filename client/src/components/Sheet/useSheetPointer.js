import { useCallback, useEffect, useRef, useState } from "react";
import { v4 as uuidv4 } from "uuid";
import {
    GRID, MARKER_STEP, MARK_STEP,
    edgeEndpoints, handleToWorld, itemsInRect, nearestPort, snapAtom, snapMark, snapStep,
    unavailablePorts, worldToHandle, worldToPortHandle, STRAIGHT_TOLERANCE,
} from "../../graph/geometry";

/** How close (screen px) a press must be to a port to start an edge. */
const PORT_HIT = 10;

/** How close (screen px) the pointer must come to a port for an edge to snap to it. */
const PORT_SNAP = 22;

/** Movement (screen px) below which a press on an atom counts as a click. */
const CLICK_SLOP = 3;

/** Gestures that change the graph as they go, and end in one commit. */
const COMMITTED = [
    "atom", "frameMove", "frameResize", "expansionMove", "expansionResize",
    "expansionApex", "label", "handle", "moveSelection",
];

/** Which corners each frame handle moves. */
const CORNERS = { nw: ["x1", "y1"], ne: ["x2", "y1"], sw: ["x1", "y2"], se: ["x2", "y2"] };

const place = (point, free) => (free ? point : snapMark(point));

const hasItem = (sel, kind, id) => sel.some(item => item.kind === kind && item.id === id);

const mergeUnique = (base, extra) => {
    const seen = new Set(base.map(i => `${i.kind}:${i.id}`));
    const out = [...base];
    extra.forEach(item => {
        const key = `${item.kind}:${item.id}`;
        if (!seen.has(key)) {
            seen.add(key);
            out.push(item);
        }
    });
    return out;
};

const toggleItem = (sel, kind, id) => (
    hasItem(sel, kind, id)
        ? sel.filter(item => !(item.kind === kind && item.id === id))
        : [...sel, { kind, id }]
);

const buildMoveGesture = (g, sel, world, client, clickAction) => {
    const ids = { atoms: [], frames: [], expansions: [], labels: [] };
    sel.forEach(item => {
        if (item.kind === "atom" && g.atoms[item.id]) ids.atoms.push(item.id);
        else if (item.kind === "frame" && g.frames[item.id]) ids.frames.push(item.id);
        else if (item.kind === "expansion" && (g.expansions || {})[item.id]) ids.expansions.push(item.id);
        else if (item.kind === "label" && g.labels[item.id]) ids.labels.push(item.id);
    });

    let step = MARK_STEP;
    let anchorStart = null;
    const fullAtom = ids.atoms.find(id => snapStep(g.atoms[id].type) === GRID);
    if (fullAtom) {
        step = GRID;
        anchorStart = { x: g.atoms[fullAtom].x, y: g.atoms[fullAtom].y };
    } else if (ids.atoms.some(id => snapStep(g.atoms[id].type) === MARKER_STEP)) {
        step = MARKER_STEP;
        const halfId = ids.atoms.find(id => snapStep(g.atoms[id].type) === MARKER_STEP);
        anchorStart = { x: g.atoms[halfId].x, y: g.atoms[halfId].y };
    } else if (ids.atoms.length > 0) {
        const a = g.atoms[ids.atoms[0]];
        anchorStart = { x: a.x, y: a.y };
    } else if (ids.frames.length > 0) {
        const f = g.frames[ids.frames[0]];
        anchorStart = { x: f.x1, y: f.y1 };
    } else if (ids.expansions.length > 0) {
        const ex = g.expansions[ids.expansions[0]];
        anchorStart = { x: ex.x1, y: ex.y1 };
    } else if (ids.labels.length > 0) {
        const l = g.labels[ids.labels[0]];
        anchorStart = { x: l.x, y: l.y };
    }

    return {
        kind: "moveSelection",
        ids,
        start: world,
        anchorStart,
        step,
        applied: { x: 0, y: 0 },
        press: client,
        moved: false,
        clickAction,
    };
};

/**
 * The sheet's pointer state machine. One gesture runs at a time, with the
 * pointer captured by the sheet's <svg> so it can't be lost mid-drag:
 *
 * - boxSelect: drag on empty sheet (including Mac 3-finger drag) to select
 *   items in a rectangle; Shift adds to the current selection.
 * - moveSelection: drag any selected item in a multi-selection to move all
 *   selected atoms, frames, expansions and labels together.
 * - atom / label / frameMove / expansionMove: single-item drag.
 * - edge: press a free port, drag to another atom's free port.
 * - handle / frameResize / expansionResize / expansionApex: drag editing handles.
 * - pan: hold Space + drag, or middle-button drag, to move the view.
 *
 * @param {object} options
 * @param {object} options.svgRef - ref to the sheet's <svg>
 * @param {object} options.graph - the current graph
 * @param {function} options.dispatch - history dispatch
 * @param {number} options.zoom
 * @param {Array<{kind:string, id:string}>} options.selection
 * @param {function} options.onSelect - receives the next selection array
 * @param {function} options.onEdgeDrawn - receives the id of a new edge
 * @param {function} options.panBy - moves the view by (dx, dy) world units
 * @param {string|null} options.tool - armed draw tool, if any
 * @param {function} options.onFrameDrawn - called when a frame/expansion finishes drawing
 *
 * @returns {{ handlers: object, drawing: object|null, marquee: object|null, panning: boolean, toWorld: function }}
 */
const useSheetPointer = ({ svgRef, graph, dispatch, zoom, selection, onSelect, onEdgeDrawn, panBy, tool, onFrameDrawn }) => {
    const latest = useRef({});
    latest.current = { graph, zoom, selection, tool };

    const gesture = useRef(null);
    const spaceRef = useRef(false);
    const [spaceHeld, setSpaceHeld] = useState(false);
    const [panningActive, setPanningActive] = useState(false);
    const [drawing, setDrawing] = useState(null);
    const [marquee, setMarquee] = useState(null);

    /** Client (screen) coordinates → world coordinates. */
    const toWorld = useCallback((clientX, clientY) => {
        const svg = svgRef.current;
        const matrix = svg && svg.getScreenCTM();
        if (!matrix) return { x: 0, y: 0 };
        const point = svg.createSVGPoint();
        point.x = clientX;
        point.y = clientY;
        const world = point.matrixTransform(matrix.inverse());
        return { x: world.x, y: world.y };
    }, [svgRef]);

    const capture = (e) => {
        try { svgRef.current.setPointerCapture(e.pointerId); } catch (err) { /* already released */ }
    };

    const endGesture = useCallback((cancelled) => {
        const g = gesture.current;
        gesture.current = null;
        setDrawing(null);
        setMarquee(null);
        setPanningActive(false);
        if (!g) return;
        if (cancelled && g.kind === "boxSelect") {
            onSelect(g.base);
            return;
        }
        if (COMMITTED.includes(g.kind)) dispatch({ type: cancelled ? "cancel" : "commit" });
    }, [dispatch, onSelect]);

    // Spacebar arms panning; Esc cancels a gesture in progress.
    useEffect(() => {
        const onKeyDown = (e) => {
            if (e.key === "Escape" && gesture.current) {
                e.stopPropagation();
                endGesture(true);
                return;
            }
            if (e.code === "Space" && !e.repeat) {
                const t = e.target;
                const interactive = t && t.closest && t.closest("button, a, input, select, textarea, [contenteditable]");
                if (!interactive) {
                    e.preventDefault();
                    spaceRef.current = true;
                    setSpaceHeld(true);
                }
            }
        };
        const onKeyUp = (e) => {
            if (e.code === "Space") {
                spaceRef.current = false;
                setSpaceHeld(false);
            }
        };
        const onBlur = () => {
            spaceRef.current = false;
            setSpaceHeld(false);
        };
        document.addEventListener("keydown", onKeyDown, true);
        document.addEventListener("keyup", onKeyUp, true);
        window.addEventListener("blur", onBlur);
        return () => {
            document.removeEventListener("keydown", onKeyDown, true);
            document.removeEventListener("keyup", onKeyUp, true);
            window.removeEventListener("blur", onBlur);
        };
    }, [endGesture]);

    const startItemInteraction = (e, g, sel, world, kind, id, startSingle) => {
        const already = hasItem(sel, kind, id);
        let activeSel = sel;
        let clickAction = null;

        if (already) {
            clickAction = e.shiftKey ? toggleItem(sel, kind, id) : (sel.length > 1 ? [{ kind, id }] : null);
        } else {
            activeSel = e.shiftKey ? [...sel, { kind, id }] : [{ kind, id }];
            onSelect(activeSel);
        }

        const hasMovable = activeSel.some(item => item.kind !== "edge");
        if (activeSel.length > 1 && hasMovable) {
            gesture.current = buildMoveGesture(g, activeSel, world, { x: e.clientX, y: e.clientY }, clickAction);
            capture(e);
            return;
        }
        if (kind === "edge") return;
        startSingle(clickAction);
    };

    const onPointerDown = (e) => {
        const { graph: g, zoom: z, selection: sel, tool: armed } = latest.current;
        if (gesture.current) return;

        if (e.button === 1 || (e.button === 0 && spaceRef.current)) {
            e.preventDefault();
            gesture.current = { kind: "pan", last: { x: e.clientX, y: e.clientY } };
            setPanningActive(true);
            capture(e);
            return;
        }
        if (e.button !== 0) return;

        const world = toWorld(e.clientX, e.clientY);

        // 0. A drawing tool is armed: draw a frame or expansion from here.
        if (armed) {
            const start = place(world, e.altKey);
            const isExpansion = armed === "expansionDown" || armed === "expansionUp";
            gesture.current = isExpansion
                ? { kind: "expansionDraw", start, direction: armed === "expansionUp" ? "up" : "down" }
                : { kind: "frameDraw", start, background: armed === "frameShaded" };
            setMarquee({ kind: armed, x1: start.x, y1: start.y, x2: start.x, y2: start.y });
            onSelect([]);
            capture(e);
            return;
        }

        const single = sel.length === 1 ? sel[0] : null;

        // 1a. A corner handle of the single selected frame.
        const cornerEl = e.target.closest && e.target.closest("[data-frame-handle]");
        if (cornerEl && single && single.kind === "frame" && g.frames[single.id]) {
            gesture.current = { kind: "frameResize", id: single.id, corner: cornerEl.getAttribute("data-frame-handle") };
            capture(e);
            return;
        }

        // 1b. The apex or corner handle of the single selected expansion.
        const expApexEl = e.target.closest && e.target.closest("[data-expansion-apex]");
        if (expApexEl && single && single.kind === "expansion" && (g.expansions || {})[single.id]) {
            gesture.current = { kind: "expansionApex", id: single.id };
            capture(e);
            return;
        }
        const expCornerEl = e.target.closest && e.target.closest("[data-expansion-handle]");
        if (expCornerEl && single && single.kind === "expansion" && (g.expansions || {})[single.id]) {
            gesture.current = { kind: "expansionResize", id: single.id, corner: expCornerEl.getAttribute("data-expansion-handle") };
            capture(e);
            return;
        }

        // 1c. A tangent handle of the single selected edge.
        const handleEl = e.target.closest && e.target.closest("[data-handle]");
        if (handleEl && single && single.kind === "edge" && g.edges[single.id]) {
            gesture.current = { kind: "handle", id: single.id, which: handleEl.getAttribute("data-handle") };
            capture(e);
            return;
        }

        // 2. A free port its atom can still use: start drawing an edge.
        const occupied = unavailablePorts(g);
        const port = nearestPort(g, world, PORT_HIT / z, { occupied });
        if (port) {
            const from = { atom: port.atom, port: port.port };
            gesture.current = { kind: "edge", from, origin: { x: port.x, y: port.y }, occupied };
            setDrawing({ from, origin: { x: port.x, y: port.y }, to: world, target: null });
            onSelect([]);
            capture(e);
            return;
        }

        // 3. An atom's body: select/toggle or move selection.
        const atomEl = e.target.closest && e.target.closest("[data-atom]");
        const atom = atomEl && g.atoms[atomEl.getAttribute("data-atom")];
        if (atom) {
            startItemInteraction(e, g, sel, world, "atom", atom.id, (clickAction) => {
                gesture.current = {
                    kind: "atom",
                    id: atom.id,
                    grab: { x: world.x - atom.x, y: world.y - atom.y },
                    press: { x: e.clientX, y: e.clientY },
                    moved: false,
                    clickAction,
                };
                capture(e);
            });
            return;
        }

        // 4a. A label.
        const labelEl = e.target.closest && e.target.closest("[data-label]");
        const label = labelEl && g.labels[labelEl.getAttribute("data-label")];
        if (label) {
            startItemInteraction(e, g, sel, world, "label", label.id, (clickAction) => {
                gesture.current = {
                    kind: "label",
                    id: label.id,
                    grab: { x: world.x - label.x, y: world.y - label.y },
                    press: { x: e.clientX, y: e.clientY },
                    moved: false,
                    clickAction,
                };
                capture(e);
            });
            return;
        }

        // 4b. An edge.
        const edgeEl = e.target.closest && e.target.closest("[data-edge]");
        const edgeId = edgeEl && edgeEl.getAttribute("data-edge");
        if (edgeId && g.edges[edgeId]) {
            startItemInteraction(e, g, sel, world, "edge", edgeId, () => {});
            return;
        }

        // 5a. An expansion triangle.
        const expEl = e.target.closest && e.target.closest("[data-expansion]");
        const exp = expEl && (g.expansions || {})[expEl.getAttribute("data-expansion")];
        if (exp) {
            startItemInteraction(e, g, sel, world, "expansion", exp.id, (clickAction) => {
                gesture.current = {
                    kind: "expansionMove",
                    id: exp.id,
                    grab: { x: world.x - exp.x1, y: world.y - exp.y1 },
                    size: { x: exp.x2 - exp.x1, y: exp.y2 - exp.y1 },
                    apexOffset: exp.apexX - exp.x1,
                    press: { x: e.clientX, y: e.clientY },
                    moved: false,
                    clickAction,
                };
                capture(e);
            });
            return;
        }

        // 5b. A frame's border.
        const frameEl = e.target.closest && e.target.closest("[data-frame]");
        const frame = frameEl && g.frames[frameEl.getAttribute("data-frame")];
        if (frame) {
            startItemInteraction(e, g, sel, world, "frame", frame.id, (clickAction) => {
                gesture.current = {
                    kind: "frameMove",
                    id: frame.id,
                    grab: { x: world.x - frame.x1, y: world.y - frame.y1 },
                    size: { x: frame.x2 - frame.x1, y: frame.y2 - frame.y1 },
                    press: { x: e.clientX, y: e.clientY },
                    moved: false,
                    clickAction,
                };
                capture(e);
            });
            return;
        }

        // 6. Empty sheet: drag to box-select (click deselects unless Shift is held).
        gesture.current = {
            kind: "boxSelect",
            start: world,
            press: { x: e.clientX, y: e.clientY },
            moved: false,
            additive: e.shiftKey,
            base: sel,
        };
        setMarquee({ kind: "select", x1: world.x, y1: world.y, x2: world.x, y2: world.y });
        capture(e);
    };

    const onPointerMove = (e) => {
        const g = gesture.current;
        if (!g) return;
        const { graph: current, zoom: z } = latest.current;

        if (g.kind === "pan") {
            panBy(-(e.clientX - g.last.x) / z, -(e.clientY - g.last.y) / z);
            g.last = { x: e.clientX, y: e.clientY };
            return;
        }

        const world = toWorld(e.clientX, e.clientY);

        if (g.kind === "boxSelect") {
            if (!g.moved && Math.hypot(e.clientX - g.press.x, e.clientY - g.press.y) < CLICK_SLOP) return;
            g.moved = true;
            const rect = { kind: "select", x1: g.start.x, y1: g.start.y, x2: world.x, y2: world.y };
            setMarquee(rect);
            const hits = itemsInRect(current, rect);
            onSelect(g.additive ? mergeUnique(g.base, hits) : hits);
            return;
        }

        if (g.kind === "moveSelection") {
            if (!g.moved && Math.hypot(e.clientX - g.press.x, e.clientY - g.press.y) < CLICK_SLOP) return;
            g.moved = true;
            const rawDx = world.x - g.start.x;
            const rawDy = world.y - g.start.y;
            let targetDx;
            let targetDy;
            if (e.altKey || !g.anchorStart) {
                targetDx = Math.round(rawDx * 100) / 100;
                targetDy = Math.round(rawDy * 100) / 100;
            } else {
                const step = e.shiftKey ? Math.min(g.step, MARKER_STEP) : g.step;
                const snappedX = Math.round((g.anchorStart.x + rawDx) / step) * step;
                const snappedY = Math.round((g.anchorStart.y + rawDy) / step) * step;
                targetDx = snappedX - g.anchorStart.x;
                targetDy = snappedY - g.anchorStart.y;
            }
            const dx = targetDx - g.applied.x;
            const dy = targetDy - g.applied.y;
            if (dx !== 0 || dy !== 0) {
                g.applied = { x: targetDx, y: targetDy };
                dispatch({ type: "moveSelection", ids: g.ids, dx, dy, transient: true });
            }
            return;
        }

        if (g.kind === "atom") {
            if (!g.moved && Math.hypot(e.clientX - g.press.x, e.clientY - g.press.y) < CLICK_SLOP) return;
            g.moved = true;
            const free = { x: world.x - g.grab.x, y: world.y - g.grab.y };
            const atom = current.atoms[g.id];
            const fineStep = e.shiftKey && atom ? Math.min(snapStep(atom.type), MARKER_STEP) : undefined;
            const position = e.altKey || !atom ? free : snapAtom(atom.type, free, fineStep);
            dispatch({ type: "moveAtom", id: g.id, x: position.x, y: position.y, transient: true });
            return;
        }

        if (g.kind === "label" || g.kind === "frameMove" || g.kind === "expansionMove") {
            if (!g.moved && Math.hypot(e.clientX - g.press.x, e.clientY - g.press.y) < CLICK_SLOP) return;
            g.moved = true;
            const at = place({ x: world.x - g.grab.x, y: world.y - g.grab.y }, e.altKey);
            if (g.kind === "label") {
                dispatch({ type: "setLabel", id: g.id, x: at.x, y: at.y, transient: true });
            } else if (g.kind === "frameMove") {
                dispatch({ type: "setFrame", id: g.id, x1: at.x, y1: at.y, x2: at.x + g.size.x, y2: at.y + g.size.y, transient: true });
            } else {
                dispatch({
                    type: "setExpansion",
                    id: g.id,
                    x1: at.x,
                    y1: at.y,
                    x2: at.x + g.size.x,
                    y2: at.y + g.size.y,
                    apexX: at.x + g.apexOffset,
                    transient: true,
                });
            }
            return;
        }

        if (g.kind === "frameResize" || g.kind === "expansionResize") {
            const at = place(world, e.altKey);
            const [kx, ky] = CORNERS[g.corner] || [];
            if (kx) {
                const type = g.kind === "frameResize" ? "setFrame" : "setExpansion";
                dispatch({ type, id: g.id, [kx]: at.x, [ky]: at.y, transient: true });
            }
            return;
        }

        if (g.kind === "expansionApex") {
            const at = place(world, e.altKey);
            dispatch({ type: "setExpansion", id: g.id, apexX: at.x, transient: true });
            return;
        }

        if (g.kind === "frameDraw" || g.kind === "expansionDraw") {
            const at = place(world, e.altKey);
            setMarquee(prev => ({ ...prev, x1: g.start.x, y1: g.start.y, x2: at.x, y2: at.y }));
            return;
        }

        if (g.kind === "edge") {
            const target = nearestPort(current, world, PORT_SNAP / z, { excludeAtom: g.from.atom, occupied: g.occupied });
            setDrawing({ from: g.from, origin: g.origin, to: target ? { x: target.x, y: target.y } : world, target });
            return;
        }

        if (g.kind === "handle") {
            const edge = current.edges[g.id];
            const ends = edge && edgeEndpoints(current, edge);
            if (!ends) return;
            const [port, dir] = g.which === "h1" ? [ends.p0, ends.d0] : [ends.p3, ends.d3];
            // Settle onto the chord when close, so a straight diagonal (the
            // strands of \afcx) is easy to get.
            const onChord = worldToHandle(world, ends.p0, ends.p3);
            const point = Math.abs(onChord.n) < STRAIGHT_TOLERANCE / 2
                ? handleToWorld({ t: onChord.t, n: 0 }, ends.p0, ends.p3)
                : world;
            const value = worldToPortHandle(point, port, dir, ends.span);
            // And onto the port's own direction, so the default way out is easy to get back.
            if (Math.abs(value.n) < STRAIGHT_TOLERANCE / 2) value.n = 0;
            dispatch({ type: "setEdgeHandle", id: g.id, which: g.which, value, transient: true });
        }
    };

    const onPointerUp = (e) => {
        const g = gesture.current;
        if (!g) return;

        if (g.kind === "boxSelect") {
            const { graph: current } = latest.current;
            const world = toWorld(e.clientX, e.clientY);
            gesture.current = null;
            setMarquee(null);
            if (!g.moved) {
                if (!g.additive) onSelect([]);
            } else {
                const hits = itemsInRect(current, { x1: g.start.x, y1: g.start.y, x2: world.x, y2: world.y });
                onSelect(g.additive ? mergeUnique(g.base, hits) : hits);
            }
            return;
        }

        if (g.kind === "edge") {
            const { graph: current, zoom: z } = latest.current;
            const world = toWorld(e.clientX, e.clientY);
            const target = nearestPort(current, world, PORT_SNAP / z, { excludeAtom: g.from.atom, occupied: g.occupied });
            gesture.current = null;
            setDrawing(null);
            if (target) {
                const id = uuidv4();
                dispatch({ type: "addEdge", id, from: g.from, to: { atom: target.atom, port: target.port } });
                onSelect([{ kind: "edge", id }]);
                onEdgeDrawn(id);
            }
            return;
        }

        if (g.kind === "frameDraw" || g.kind === "expansionDraw") {
            const at = place(toWorld(e.clientX, e.clientY), e.altKey);
            gesture.current = null;
            setMarquee(null);
            const id = uuidv4();
            const rect = { x1: g.start.x, y1: g.start.y, x2: at.x, y2: at.y };
            // A click without a drag draws nothing (the reducer refuses empty boxes).
            if (Math.abs(rect.x2 - rect.x1) >= 1 && Math.abs(rect.y2 - rect.y1) >= 1) {
                if (g.kind === "frameDraw") {
                    dispatch({ type: "addFrame", id, ...rect, background: g.background });
                    onSelect([{ kind: "frame", id }]);
                } else {
                    dispatch({ type: "addExpansion", id, ...rect, direction: g.direction });
                    onSelect([{ kind: "expansion", id }]);
                }
                onFrameDrawn(id);
            }
            return;
        }

        if (!g.moved && g.clickAction) {
            onSelect(g.clickAction);
        }
        endGesture(false);
    };

    const onPointerCancel = () => endGesture(true);

    return {
        handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel },
        drawing,
        marquee,
        panning: panningActive ? "active" : (spaceHeld ? "ready" : null),
        toWorld,
    };
};

export default useSheetPointer;
