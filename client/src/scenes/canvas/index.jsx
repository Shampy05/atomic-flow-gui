import React, { useEffect, useMemo, useRef, useState } from "react";
import { useDrop } from "react-dnd";
import AtomView from "../../components/Sheet/AtomView";
import EdgeView, { EdgeHandles } from "../../components/Sheet/EdgeView";
import GridLayer from "../../components/Sheet/GridLayer";
import {
    FrameView, FrameHandles, FramePreview,
    ExpansionView, ExpansionHandles, ExpansionPreview,
    SelectPreview, LabelView,
} from "../../components/Sheet/MarkViews";
import { isEmptyGraph } from "../../graph/model";
import useSheetPointer from "../../components/Sheet/useSheetPointer";
import { bezierPath, draftBezier, edgeBezier, isCompactMark, isMarker, occupiedPorts, portDirection, unavailablePorts } from "../../graph/geometry";
import { keyFor } from "../../constants/atoms";

/** Zoom limits. */
export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 4;

const clampZoom = (z) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));

/**
 * The figure sheet: one SVG in world coordinates (origin on the grid origin)
 * holding the grid, the edges, the atoms and the editing marks. React draws
 * everything; useSheetPointer handles every pointer gesture.
 *
 * @param {object} props
 * @param {object} props.graph - the graph model
 * @param {function} props.dispatch - history dispatch
 * @param {Array<{kind:string, id:string}>} props.selection - selected items
 * @param {function} props.onSelect - receives the next selection array
 * @param {object} props.view - { zoom, pan: {x, y} } with pan the world point at the centre
 * @param {function} props.setView - updates the view
 * @param {function} props.onDropAtom - (atomType, worldPoint) for palette drops
 * @param {function} props.onEditEdge - (edgeId, isNew) opens the edge dialog
 * @param {function} props.onEditMark - (kind, id) opens a frame's or label's dialog
 * @param {string|null} props.tool - 'frame' or 'frameShaded' while the frame tool is armed
 * @param {function} props.onFrameDrawn - called with a new frame's id
 * @param {function} [props.onViewportResize] - notified with `{ width, height }` when the sheet resizes
 *
 * @returns {JSX.Element} Canvas
 */
const Canvas = ({ graph, dispatch, selection, onSelect, view, setView, onDropAtom, onEditEdge, onEditMark, tool, onFrameDrawn, onViewportResize }) => {
    const sheetRef = useRef(null);
    const svgRef = useRef(null);
    const [size, setSize] = useState({ width: 0, height: 0 });
    const { zoom, pan } = view;
    const resizeRef = useRef(onViewportResize);
    resizeRef.current = onViewportResize;

    /** Track the sheet's size; the view is centred on `pan` whatever it is. */
    useEffect(() => {
        const el = sheetRef.current;
        if (!el) return undefined;
        const measure = () => {
            const next = { width: el.clientWidth, height: el.clientHeight };
            setSize(next);
            if (resizeRef.current) resizeRef.current(next);
        };
        measure();
        if (typeof ResizeObserver === "undefined") {
            window.addEventListener("resize", measure);
            return () => window.removeEventListener("resize", measure);
        }
        const observer = new ResizeObserver(measure);
        observer.observe(el);
        return () => observer.disconnect();
    }, []);

    const visible = {
        x: pan.x - size.width / zoom / 2,
        y: pan.y - size.height / zoom / 2,
        width: size.width / zoom,
        height: size.height / zoom,
    };

    const panBy = (dx, dy) => setView(v => ({ ...v, pan: { x: v.pan.x + dx, y: v.pan.y + dy } }));

    const { handlers, drawing, marquee, panning, toWorld } = useSheetPointer({
        svgRef,
        graph,
        dispatch,
        zoom,
        selection,
        onSelect,
        onEdgeDrawn: (id) => onEditEdge(id, true),
        panBy,
        tool,
        onFrameDrawn,
    });

    /** Wheel pans; Ctrl/⌘ + wheel (and trackpad pinch) zooms around the pointer. */
    const latestView = useRef(view);
    latestView.current = view;
    useEffect(() => {
        const svg = svgRef.current;
        if (!svg) return undefined;
        const onWheel = (e) => {
            e.preventDefault();
            const { zoom: z, pan: p } = latestView.current;
            if (e.ctrlKey || e.metaKey) {
                const next = clampZoom(z * Math.exp(-e.deltaY * 0.01));
                const w = toWorld(e.clientX, e.clientY);
                const k = z / next;
                setView({ zoom: next, pan: { x: w.x - (w.x - p.x) * k, y: w.y - (w.y - p.y) * k } });
            } else {
                setView({ zoom: z, pan: { x: p.x + e.deltaX / z, y: p.y + e.deltaY / z } });
            }
        };
        svg.addEventListener("wheel", onWheel, { passive: false });
        return () => svg.removeEventListener("wheel", onWheel);
    }, [toWorld, setView]);

    /** Atoms dragged in from the palette land on the grid point under the pointer. */
    const dropRef = useRef(onDropAtom);
    dropRef.current = onDropAtom;
    const [, drop] = useDrop(() => ({
        accept: "svg",
        drop: (item, monitor) => {
            const pointer = monitor.getClientOffset();
            if (pointer) dropRef.current(item.id, toWorld(pointer.x, pointer.y));
        },
    }), [toWorld]);
    drop(sheetRef);

    const occupied = useMemo(() => occupiedPorts(graph), [graph]);
    const unavailable = useMemo(() => unavailablePorts(graph), [graph]);

    /** Compact marks draw (and take clicks) above atoms: they sit on stub ends, inside an atom's area. */
    const drawOrder = useMemo(() => {
        const compact = (id) => isCompactMark(graph.atoms[id].type);
        return [...graph.order.atoms.filter(id => !compact(id)), ...graph.order.atoms.filter(compact)];
    }, [graph]);

    /** Key letters count exported atoms only (not markers), matching the index. */
    const keys = useMemo(() => {
        const byId = {};
        graph.order.atoms.filter(id => !isMarker(graph.atoms[id].type)).forEach((id, index) => { byId[id] = keyFor(index); });
        return byId;
    }, [graph]);

    const selectedByKind = useMemo(() => {
        const sets = { atom: new Set(), edge: new Set(), frame: new Set(), expansion: new Set(), label: new Set() };
        selection.forEach(item => {
            if (sets[item.kind]) sets[item.kind].add(item.id);
        });
        return sets;
    }, [selection]);

    /** When one atom is selected, its neighbours stay at full strength; when several are selected, keep selected atoms and touching edges bright. */
    const hasSelectedAtoms = selectedByKind.atom.size > 0;
    const connected = new Set(selectedByKind.atom);
    if (selectedByKind.atom.size === 1) {
        const only = [...selectedByKind.atom][0];
        Object.values(graph.edges).forEach(edge => {
            if (edge.from.atom === only) connected.add(edge.to.atom);
            if (edge.to.atom === only) connected.add(edge.from.atom);
        });
    }

    const single = selection.length === 1 ? selection[0] : null;
    const selectedEdge = single && single.kind === "edge" ? graph.edges[single.id] : null;
    const selectedBezier = selectedEdge && edgeBezier(graph, selectedEdge);

    const selectedFrame = single && single.kind === "frame" ? graph.frames[single.id] : null;
    const selectedExpansion = single && single.kind === "expansion" ? (graph.expansions || {})[single.id] : null;

    const onDoubleClick = (e) => {
        const markEl = e.target.closest && e.target.closest("[data-label], [data-frame], [data-expansion]");
        if (markEl) {
            const kind = markEl.hasAttribute("data-label")
                ? "label"
                : markEl.hasAttribute("data-frame")
                    ? "frame"
                    : "expansion";
            const id = markEl.getAttribute(`data-${kind}`);
            const map = kind === "label" ? graph.labels : kind === "frame" ? graph.frames : (graph.expansions || {});
            if (map[id]) onEditMark(kind, id);
            return;
        }
        const edgeEl = e.target.closest && e.target.closest("[data-edge]");
        if (edgeEl && graph.edges[edgeEl.getAttribute("data-edge")]) {
            onEditEdge(edgeEl.getAttribute("data-edge"), false);
        }
    };

    const isEmpty = isEmptyGraph(graph);
    const cursor = panning === "active"
        ? "grabbing"
        : panning === "ready"
            ? "grab"
            : (drawing || tool ? "crosshair" : undefined);

    return (
        <div ref={sheetRef} className="sheet" aria-label="Figure sheet">
            {isEmpty && (
                <div className="sheet-empty">
                    <div className="sheet-empty__body">
                        <h2>Start your flow</h2>
                        <ol>
                            <li>Drag an atom from the Atoms list onto the sheet. It lands on the nearest grid point.</li>
                            <li>Drag from one atom's node to another's to draw an edge, then set its colour, labels and line style.</li>
                            <li>Drag across the sheet to select multiple items, then drag to move them or press Delete to remove them.</li>
                            <li>Pick Frame or Expansion and drag on the sheet; drop a Label to name it.</li>
                        </ol>
                    </div>
                </div>
            )}
            <svg
                ref={svgRef}
                className="sheet-svg"
                viewBox={`${visible.x} ${visible.y} ${visible.width || 1} ${visible.height || 1}`}
                style={{ cursor }}
                onDoubleClick={onDoubleClick}
                {...handlers}
            >
                <GridLayer view={visible} zoom={zoom} showLabels={!isEmpty} />
                <g className="frames">
                    {graph.order.frames.map(id => (
                        <FrameView key={id} frame={graph.frames[id]} selected={selectedByKind.frame.has(id)} />
                    ))}
                </g>
                <g className="expansions">
                    {(graph.order.expansions || []).map(id => (
                        <ExpansionView
                            key={id}
                            expansion={graph.expansions[id]}
                            selected={selectedByKind.expansion.has(id)}
                        />
                    ))}
                </g>
                <g className="edges">
                    {graph.order.edges.map(id => {
                        const edge = graph.edges[id];
                        const bezier = edgeBezier(graph, edge);
                        if (!bezier) return null;
                        const touches = !hasSelectedAtoms
                            || selectedByKind.atom.has(edge.from.atom)
                            || selectedByKind.atom.has(edge.to.atom)
                            || selectedByKind.edge.has(id);
                        return (
                            <EdgeView
                                key={id}
                                edge={edge}
                                bezier={bezier}
                                selected={selectedByKind.edge.has(id)}
                                receded={!touches}
                            />
                        );
                    })}
                </g>
                <g className="atoms">
                    {drawOrder.map(id => (
                        <AtomView
                            key={id}
                            atom={graph.atoms[id]}
                            keyLabel={keys[id] || null}
                            selected={selectedByKind.atom.has(id)}
                            receded={hasSelectedAtoms && !connected.has(id)}
                            occupied={occupied}
                            unavailable={unavailable}
                            drawing={drawing}
                        />
                    ))}
                </g>
                <g className="labels">
                    {graph.order.labels.map(id => (
                        <LabelView key={id} label={graph.labels[id]} selected={selectedByKind.label.has(id)} />
                    ))}
                </g>
                {marquee && (marquee.kind === "select"
                    ? <SelectPreview marquee={marquee} />
                    : (marquee.kind === "expansionDown" || marquee.kind === "expansionUp"
                        ? <ExpansionPreview marquee={marquee} />
                        : <FramePreview marquee={marquee} />))}
                {selectedFrame && <FrameHandles frame={selectedFrame} zoom={zoom} />}
                {selectedExpansion && <ExpansionHandles expansion={selectedExpansion} zoom={zoom} />}
                {drawing && (
                    <path
                        className="edge-preview"
                        d={bezierPath(draftBezier(
                            drawing.origin,
                            portDirection(graph.atoms[drawing.from.atom], drawing.from.port),
                            drawing.to,
                            drawing.target && portDirection(graph.atoms[drawing.target.atom], drawing.target.port),
                        ))}
                    />
                )}
                {selectedBezier && <EdgeHandles bezier={selectedBezier} zoom={zoom} />}
            </svg>
        </div>
    );
};

export default Canvas;
