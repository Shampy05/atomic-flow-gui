import { useCallback, useEffect, useRef, useState } from "react";
import { v4 as uuidv4 } from "uuid";
import {
    edgeEndpoints, nearestPort, occupiedPorts, snap, snapMark, worldToHandle, STRAIGHT_TOLERANCE,
} from "../../graph/geometry";

/** How close (screen px) a press must be to a port to start an edge. */
const PORT_HIT = 10;

/** How close (screen px) the pointer must come to a port for an edge to snap to it. */
const PORT_SNAP = 22;

/** Movement (screen px) below which a press on an atom counts as a click. */
const CLICK_SLOP = 3;

/** Gestures that change the graph as they go, and end in one commit. */
const COMMITTED = ["atom", "handle", "frameMove", "frameResize", "label"];

/** Which corners each frame handle moves. */
const CORNERS = { nw: ["x1", "y1"], ne: ["x2", "y1"], sw: ["x1", "y2"], se: ["x2", "y2"] };

const place = (point, free) => (free ? point : snapMark(point));

/**
 * The sheet's pointer state machine. One gesture runs at a time, with the
 * pointer captured by the sheet's <svg> so it can't be lost mid-drag:
 *
 * - atom: press an atom's body, drag to move it. It snaps to the grid unless
 *   Alt is held. A press without movement just selects.
 * - edge: press a free port, drag to another atom's free port. Releasing
 *   anywhere else cancels; nothing is left behind.
 * - handle: drag a tangent handle of the selected edge to bend that end.
 * - pan: drag empty sheet (or with the middle button) to move the view.
 * - frame: with the frame tool armed, drag anywhere to draw a frame. A
 *   selected frame moves by its border and resizes by its corner handles.
 * - label: press a label to select it, drag to move it.
 *
 * Frames and labels snap to quarter squares, atoms to grid points; Alt
 * places either freely.
 *
 * Drags dispatch `transient` updates and one `commit` on release, so each
 * gesture is a single undo step. Esc cancels a gesture in progress.
 *
 * @param {object} options
 * @param {object} options.svgRef - ref to the sheet's <svg>
 * @param {object} options.graph - the current graph
 * @param {function} options.dispatch - history dispatch
 * @param {number} options.zoom
 * @param {object|null} options.selection - { kind: 'atom'|'edge', id }
 * @param {function} options.onSelect - receives a selection or null
 * @param {function} options.onEdgeDrawn - receives the id of a new edge
 * @param {function} options.panBy - moves the view by (dx, dy) world units
 * @param {string|null} options.tool - 'frame' or 'frameShaded' while the frame tool is armed
 * @param {function} options.onFrameDrawn - receives the id of a new frame
 *
 * @returns {{ handlers: object, drawing: object|null, marquee: object|null, toWorld: function }}
 * where marquee is the frame being drawn, { x1, y1, x2, y2 }
 */
const useSheetPointer = ({ svgRef, graph, dispatch, zoom, selection, onSelect, onEdgeDrawn, panBy, tool, onFrameDrawn }) => {
    const latest = useRef({});
    latest.current = { graph, zoom, selection, tool };

    const gesture = useRef(null);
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
        if (!g) return;
        if (COMMITTED.includes(g.kind)) dispatch({ type: cancelled ? "cancel" : "commit" });
    }, [dispatch]);

    // Esc cancels a gesture in progress.
    useEffect(() => {
        const onKey = (e) => {
            if (e.key === "Escape" && gesture.current) {
                e.stopPropagation();
                endGesture(true);
            }
        };
        document.addEventListener("keydown", onKey, true);
        return () => document.removeEventListener("keydown", onKey, true);
    }, [endGesture]);

    const onPointerDown = (e) => {
        const { graph: g, zoom: z, selection: sel, tool: armed } = latest.current;
        if (gesture.current) return;

        if (e.button === 1) {
            e.preventDefault();
            gesture.current = { kind: "pan", last: { x: e.clientX, y: e.clientY } };
            capture(e);
            return;
        }
        if (e.button !== 0) return;

        const world = toWorld(e.clientX, e.clientY);

        // 0. The frame tool is armed: draw a frame from here.
        if (armed) {
            const start = place(world, e.altKey);
            gesture.current = { kind: "frameDraw", start, background: armed === "frameShaded" };
            setMarquee({ x1: start.x, y1: start.y, x2: start.x, y2: start.y });
            onSelect(null);
            capture(e);
            return;
        }

        // 1a. A corner handle of the selected frame.
        const cornerEl = e.target.closest && e.target.closest("[data-frame-handle]");
        if (cornerEl && sel && sel.kind === "frame" && g.frames[sel.id]) {
            gesture.current = { kind: "frameResize", id: sel.id, corner: cornerEl.getAttribute("data-frame-handle") };
            capture(e);
            return;
        }

        // 1b. A tangent handle of the selected edge.
        const handleEl = e.target.closest && e.target.closest("[data-handle]");
        if (handleEl && sel && sel.kind === "edge" && g.edges[sel.id]) {
            gesture.current = { kind: "handle", id: sel.id, which: handleEl.getAttribute("data-handle") };
            capture(e);
            return;
        }

        // 2. A free port: start drawing an edge.
        const occupied = occupiedPorts(g);
        const port = nearestPort(g, world, PORT_HIT / z, { occupied });
        if (port) {
            const from = { atom: port.atom, port: port.port };
            gesture.current = { kind: "edge", from, origin: { x: port.x, y: port.y }, occupied };
            setDrawing({ from, origin: { x: port.x, y: port.y }, to: world, target: null });
            onSelect(null);
            capture(e);
            return;
        }

        // 3. An atom's body: select it and start a move.
        const atomEl = e.target.closest && e.target.closest("[data-atom]");
        const atom = atomEl && g.atoms[atomEl.getAttribute("data-atom")];
        if (atom) {
            gesture.current = {
                kind: "atom",
                id: atom.id,
                grab: { x: world.x - atom.x, y: world.y - atom.y },
                press: { x: e.clientX, y: e.clientY },
                moved: false,
            };
            onSelect({ kind: "atom", id: atom.id });
            capture(e);
            return;
        }

        // 4a. A label: select it and start a move.
        const labelEl = e.target.closest && e.target.closest("[data-label]");
        const label = labelEl && g.labels[labelEl.getAttribute("data-label")];
        if (label) {
            gesture.current = {
                kind: "label",
                id: label.id,
                grab: { x: world.x - label.x, y: world.y - label.y },
                press: { x: e.clientX, y: e.clientY },
                moved: false,
            };
            onSelect({ kind: "label", id: label.id });
            capture(e);
            return;
        }

        // 4b. An edge: select it.
        const edgeEl = e.target.closest && e.target.closest("[data-edge]");
        if (edgeEl && g.edges[edgeEl.getAttribute("data-edge")]) {
            onSelect({ kind: "edge", id: edgeEl.getAttribute("data-edge") });
            return;
        }

        // 5. A frame's border: select it and start a move.
        const frameEl = e.target.closest && e.target.closest("[data-frame]");
        const frame = frameEl && g.frames[frameEl.getAttribute("data-frame")];
        if (frame) {
            gesture.current = {
                kind: "frameMove",
                id: frame.id,
                grab: { x: world.x - frame.x1, y: world.y - frame.y1 },
                size: { x: frame.x2 - frame.x1, y: frame.y2 - frame.y1 },
                press: { x: e.clientX, y: e.clientY },
                moved: false,
            };
            onSelect({ kind: "frame", id: frame.id });
            capture(e);
            return;
        }

        // 6. Empty sheet: deselect and pan.
        onSelect(null);
        gesture.current = { kind: "pan", last: { x: e.clientX, y: e.clientY } };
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

        if (g.kind === "atom") {
            if (!g.moved && Math.hypot(e.clientX - g.press.x, e.clientY - g.press.y) < CLICK_SLOP) return;
            g.moved = true;
            const free = { x: world.x - g.grab.x, y: world.y - g.grab.y };
            const position = e.altKey ? free : snap(free);
            dispatch({ type: "moveAtom", id: g.id, x: position.x, y: position.y, transient: true });
            return;
        }

        if (g.kind === "label" || g.kind === "frameMove") {
            if (!g.moved && Math.hypot(e.clientX - g.press.x, e.clientY - g.press.y) < CLICK_SLOP) return;
            g.moved = true;
            const at = place({ x: world.x - g.grab.x, y: world.y - g.grab.y }, e.altKey);
            if (g.kind === "label") {
                dispatch({ type: "setLabel", id: g.id, x: at.x, y: at.y, transient: true });
            } else {
                dispatch({ type: "setFrame", id: g.id, x1: at.x, y1: at.y, x2: at.x + g.size.x, y2: at.y + g.size.y, transient: true });
            }
            return;
        }

        if (g.kind === "frameResize") {
            const at = place(world, e.altKey);
            const [kx, ky] = CORNERS[g.corner] || [];
            if (kx) dispatch({ type: "setFrame", id: g.id, [kx]: at.x, [ky]: at.y, transient: true });
            return;
        }

        if (g.kind === "frameDraw") {
            const at = place(world, e.altKey);
            setMarquee({ x1: g.start.x, y1: g.start.y, x2: at.x, y2: at.y });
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
            const value = worldToHandle(world, ends.p0, ends.p3);
            // Settle onto the chord when close, so straight edges are easy to get back.
            if (Math.abs(value.n) < STRAIGHT_TOLERANCE / 2) value.n = 0;
            dispatch({ type: "setEdgeHandle", id: g.id, which: g.which, value, transient: true });
        }
    };

    const onPointerUp = (e) => {
        const g = gesture.current;
        if (!g) return;

        if (g.kind === "edge") {
            const { graph: current, zoom: z } = latest.current;
            const world = toWorld(e.clientX, e.clientY);
            const target = nearestPort(current, world, PORT_SNAP / z, { excludeAtom: g.from.atom, occupied: g.occupied });
            gesture.current = null;
            setDrawing(null);
            if (target) {
                const id = uuidv4();
                dispatch({ type: "addEdge", id, from: g.from, to: { atom: target.atom, port: target.port } });
                onSelect({ kind: "edge", id });
                onEdgeDrawn(id);
            }
            return;
        }

        if (g.kind === "frameDraw") {
            const at = place(toWorld(e.clientX, e.clientY), e.altKey);
            gesture.current = null;
            setMarquee(null);
            const id = uuidv4();
            const rect = { x1: g.start.x, y1: g.start.y, x2: at.x, y2: at.y };
            // A click without a drag draws nothing (the reducer refuses empty frames).
            if (Math.abs(rect.x2 - rect.x1) >= 1 && Math.abs(rect.y2 - rect.y1) >= 1) {
                dispatch({ type: "addFrame", id, ...rect, background: g.background });
                onSelect({ kind: "frame", id });
                onFrameDrawn(id);
            }
            return;
        }

        endGesture(false);
    };

    const onPointerCancel = () => endGesture(true);

    return {
        handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel },
        drawing,
        marquee,
        toWorld,
    };
};

export default useSheetPointer;
