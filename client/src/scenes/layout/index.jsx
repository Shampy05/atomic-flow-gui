import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Outlet } from "react-router-dom"
import { v4 as uuidv4 } from "uuid";
import Navbar from "components/Navbar";
import Sidebar from "components/Sidebar";
import SheetPanel from "components/SheetPanel";
import LinePropertiesDialog from "components/Lines/LinePropertiesDialog";
import { LabelDialog, FrameDialog, ExpansionDialog } from "components/MarkDialogs";
import Canvas, { MIN_ZOOM, MAX_ZOOM } from "../canvas";
import { exportToLatex, latexEntries, exportRequirements } from "../../latexExportLogic";
import { graphReducer } from "../../graph/reducer";
import { isEmptyGraph } from "../../graph/model";
import { withHistory, initHistory } from "../../graph/history";
import { loadGraph, saveGraph, serializeGraph, parseGraph } from "../../graph/persistence";
import { toExportModel } from "../../graph/toExportModel";
import { freeGridPoint, snapMark, duplicateOffset, graphBounds, GRID, MARKER_STEP } from "../../graph/geometry";

const historyReducer = withHistory(graphReducer);

/** The graph collection holding each kind of selectable item. */
const COLLECTION = { atom: "atoms", edge: "edges", frame: "frames", expansion: "expansions", label: "labels" };

/** Delay before an edit is written to the browser's storage. */
const AUTOSAVE_DELAY = 300;

/** Whether a key event comes from a text field, where shortcuts don't apply. */
const isTyping = (e) => {
    const tag = e.target && e.target.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target && e.target.isContentEditable);
};

/**
 * The editor: top bar, atom palette, figure sheet, and the panel holding the
 * keyed index of placed atoms and the live LaTeX.
 *
 * All sheet state is one graph (see graph/model.js) behind an undo history.
 * The sheet is saved in the browser as it changes and restored on reload.
 *
 * @returns {JSX.Element} Layout
 */
const Layout = () => {
    const [history, dispatch] = useReducer(historyReducer, undefined, () => initHistory(loadGraph()));
    const graph = history.present;

    const [rawSelection, setSelection] = useState([]);
    const [view, setView] = useState({ zoom: 1, pan: { x: 0, y: 0 } });
    const [editingEdge, setEditingEdge] = useState(null);
    // { id } for an existing label, or { isNew: true, x, y } for one being placed.
    const [editingLabel, setEditingLabel] = useState(null);
    const [editingFrame, setEditingFrame] = useState(null);
    const [editingExpansion, setEditingExpansion] = useState(null);
    const [tool, setTool] = useState(null);
    const [exportOptions, setExportOptions] = useState({ normalizeOrigin: false, wrapper: "none", scale: 1 });
    const [copiedLatex, setCopiedLatex] = useState(null);
    const [copyError, setCopyError] = useState(false);
    const [importError, setImportError] = useState(null);
    const copiedTimer = useRef(null);
    const sheetSize = useRef({ width: 0, height: 0 });
    const [justCopied, setJustCopied] = useState(false);

    // Selections can outlive their items (undo, delete); drop missing ones.
    const selection = useMemo(
        () => rawSelection.filter(item => item && (graph[COLLECTION[item.kind]] || {})[item.id]),
        [rawSelection, graph]
    );

    const exportModel = useMemo(
        () => toExportModel(graph, { normalizeOrigin: exportOptions.normalizeOrigin }),
        [graph, exportOptions.normalizeOrigin]
    );
    const latex = useMemo(
        () => exportToLatex(exportModel.SVGs, exportModel.lines, exportModel, exportOptions),
        [exportModel, exportOptions]
    );
    const entries = useMemo(() => latexEntries(exportModel.SVGs, exportModel.lines, exportModel), [exportModel]);
    const requirements = useMemo(() => exportRequirements(entries), [entries]);
    const atomCount = graph.order.atoms.length;
    const edgeCount = graph.order.edges.length;
    const sheetEmpty = isEmptyGraph(graph);

    let copyState = "idle";
    if (copyError) copyState = "error";
    else if (copiedLatex !== null && copiedLatex !== latex) copyState = "stale";
    else if (justCopied) copyState = "copied";

    /** Autosave once a change settles (never mid-drag). */
    useEffect(() => {
        if (history.pending) return undefined;
        const timer = setTimeout(() => saveGraph(graph), AUTOSAVE_DELAY);
        return () => clearTimeout(timer);
    }, [graph, history.pending]);

    const zoomBy = (factor) => setView(v => ({ ...v, zoom: Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.zoom * factor)) }));

    /**
     * Add an atom on the free grid point nearest to `point`, and select it. A
 * label instead opens its dialog, and is added (on the nearest quarter
 * square) once its text is saved.
     *
     * @param {string} atomType
     * @param {{x:number, y:number}} point - world point
     */
    const addAtomAt = useCallback((atomType, point) => {
        if (atomType === "label") {
            setEditingLabel({ isNew: true, ...snapMark(point) });
            return;
        }
        const id = uuidv4();
        const position = freeGridPoint(graph, point, atomType);
        dispatch({ type: "addAtom", id, atomType, x: position.x, y: position.y });
        setSelection([{ kind: "atom", id }]);
    }, [graph]);

    /** Place an atom without dragging: at the centre of the view. */
    const placeAtCentre = (atomType) => addAtomAt(atomType, view.pan);

    const handleCopy = useCallback(async () => {
        if (entries.length === 0) return;
        try {
            await navigator.clipboard.writeText(latex);
            setCopiedLatex(latex);
            setCopyError(false);
            setJustCopied(true);
            clearTimeout(copiedTimer.current);
            copiedTimer.current = setTimeout(() => setJustCopied(false), 2400);
        } catch (err) {
            setCopyError(true);
        }
    }, [latex, entries]);

    const handleClear = () => {
        dispatch({ type: "clear" });
        setSelection([]);
        setCopiedLatex(null);
        setCopyError(false);
        setImportError(null);
    };

    const viewToFit = useCallback((targetGraph) => {
        const bounds = graphBounds(targetGraph);
        const { width, height } = sheetSize.current;
        if (!bounds || width <= 0 || height <= 0) {
            return { zoom: 1, pan: { x: 0, y: 0 }, fitZoom: 1, bounds: null };
        }
        const fitZoom = Math.max(
            MIN_ZOOM,
            Math.min(1, (width - 96) / bounds.width, (height - 96) / bounds.height)
        );
        return { zoom: fitZoom, pan: { x: bounds.cx, y: bounds.cy }, fitZoom, bounds };
    }, []);

    const handleExportJson = useCallback(() => {
        const blob = new Blob([serializeGraph(graph)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "atomic-flow.json";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        setImportError(null);
    }, [graph]);

    const handleImportJson = useCallback(async (file) => {
        try {
            const text = await file.text();
            const parsed = parseGraph(text);
            if (!parsed) {
                setImportError("Could not open that file — expected an Atomic Builder JSON sheet.");
                return;
            }
            dispatch({ type: "load", graph: parsed });
            setSelection([]);
            setCopiedLatex(null);
            setImportError(null);
            const fitted = viewToFit(parsed);
            setView({ zoom: fitted.zoom, pan: fitted.pan });
        } catch (err) {
            setImportError("Could not read that file.");
        }
    }, [viewToFit]);

    const handleSaveEdge = (color, leftText, rightText, style, labelPosition, straighten) => {
        if (!editingEdge) return;
        dispatch({ type: "setEdgeProps", id: editingEdge.id, props: { color, leftText, rightText, style, labelPosition, straighten } });
    };

    const handleSaveLabel = (text, side) => {
        if (!editingLabel) return;
        if (editingLabel.isNew) {
            const id = uuidv4();
            dispatch({ type: "addLabel", id, x: editingLabel.x, y: editingLabel.y, text, side });
            setSelection([{ kind: "label", id }]);
        } else {
            dispatch({ type: "setLabel", id: editingLabel.id, text, side });
        }
    };

    const handleSaveFrame = (background) => {
        if (editingFrame) dispatch({ type: "setFrame", id: editingFrame.id, background });
    };

    const handleSaveExpansion = ({ direction, centreApex }) => {
        if (!editingExpansion) return;
        const exp = (graph.expansions || {})[editingExpansion.id];
        if (!exp) return;
        dispatch({
            type: "setExpansion",
            id: editingExpansion.id,
            direction,
            ...(centreApex ? { apexX: (exp.x1 + exp.x2) / 2 } : {}),
        });
    };

    const handleFlipVertical = useCallback(() => {
        if (selection.length > 1) {
            dispatch({ type: "flipVertical", items: selection });
            return;
        }
        const single = selection.length === 1 ? selection[0] : null;
        const targetId = single && (single.kind === "atom" || single.kind === "expansion")
            ? single.id
            : undefined;
        dispatch({ type: "flipVertical", id: targetId });
    }, [selection]);

    const handleDuplicate = useCallback(() => {
        const duplicable = selection.filter(i => i.kind !== "edge");
        if (duplicable.length === 0) return;
        const atomIds = duplicable.filter(i => i.kind === "atom").map(i => i.id);
        const atomSet = new Set(atomIds);
        const idMap = { atom: {}, edge: {}, frame: {}, expansion: {}, label: {} };
        const nextSelection = [];

        duplicable.forEach(item => {
            const newId = uuidv4();
            idMap[item.kind][item.id] = newId;
            nextSelection.push({ kind: item.kind, id: newId });
        });
        (graph.order.edges || []).forEach(id => {
            const edge = graph.edges[id];
            if (edge && atomSet.has(edge.from.atom) && atomSet.has(edge.to.atom)) {
                const newId = uuidv4();
                idMap.edge[id] = newId;
                nextSelection.push({ kind: "edge", id: newId });
            }
        });

        const { dx, dy } = duplicateOffset(graph, atomIds);
        dispatch({ type: "duplicateSelection", items: selection, idMap, dx, dy });
        setSelection(nextSelection);
    }, [selection, graph]);

    const handleResetView = useCallback(() => {
        const fitted = viewToFit(graph);
        if (!fitted.bounds) {
            setView({ zoom: 1, pan: { x: 0, y: 0 } });
            return;
        }
        const alreadyFitted = fitted.fitZoom < 0.99
            && Math.abs(view.zoom - fitted.fitZoom) < 0.02
            && Math.hypot(view.pan.x - fitted.bounds.cx, view.pan.y - fitted.bounds.cy) < 4;
        setView({
            zoom: alreadyFitted ? 1 : fitted.zoom,
            pan: fitted.pan,
        });
    }, [graph, view, viewToFit]);

    const editMark = (kind, id) => {
        if (kind === "label") setEditingLabel({ id });
        else if (kind === "expansion") setEditingExpansion({ id });
        else setEditingFrame({ id });
    };

    useEffect(() => () => clearTimeout(copiedTimer.current), []);

    // A new edit clears an earlier clipboard failure.
    useEffect(() => { setCopyError(false); }, [latex]);

    /**
     * Keyboard: Esc disarms the draw tool, then deselects; Delete/Backspace
     * removes the selection; arrows move selected items one grid square;
     * Enter edits a single selected edge, label, frame or expansion; F arms
     * the frame tool; V flips the selection or whole sheet; ⌘/Ctrl+A selects
     * all; ⌘/Ctrl+Z undoes and ⌘/Ctrl+Shift+Z (or Ctrl+Y) redoes; C copies the
     * LaTeX. Nothing fires while typing in a field or with a dialog open.
     */
    useEffect(() => {
        const onKey = (e) => {
            if (editingEdge || editingLabel || editingFrame || editingExpansion || isTyping(e)) return;
            const mod = e.metaKey || e.ctrlKey;
            const key = e.key.toLowerCase();

            if (mod && key === "z") {
                e.preventDefault();
                dispatch({ type: e.shiftKey ? "redo" : "undo" });
                return;
            }
            if (mod && key === "y") {
                e.preventDefault();
                dispatch({ type: "redo" });
                return;
            }
            if (mod && key === "a") {
                e.preventDefault();
                const all = [
                    ...(graph.order.atoms || []).map(id => ({ kind: "atom", id })),
                    ...(graph.order.edges || []).map(id => ({ kind: "edge", id })),
                    ...(graph.order.frames || []).map(id => ({ kind: "frame", id })),
                    ...(graph.order.expansions || []).map(id => ({ kind: "expansion", id })),
                    ...(graph.order.labels || []).map(id => ({ kind: "label", id })),
                ];
                setSelection(all);
                return;
            }
            if (mod && key === "d") {
                e.preventDefault();
                handleDuplicate();
                return;
            }
            if (mod && key === "0") {
                e.preventDefault();
                handleResetView();
                return;
            }
            if (mod || e.altKey) return;

            const single = selection.length === 1 ? selection[0] : null;

            if (e.key === "Escape" && tool) {
                setTool(null);
            } else if (e.key === "Escape" && selection.length > 0) {
                setSelection([]);
            } else if ((e.key === "Delete" || e.key === "Backspace") && selection.length > 0) {
                e.preventDefault();
                dispatch({ type: "removeSelection", items: selection });
                setSelection([]);
            } else if (e.key === "Enter" && single && single.kind !== "atom") {
                e.preventDefault();
                if (single.kind === "edge") setEditingEdge({ id: single.id, isNew: false });
                else if (single.kind === "label") setEditingLabel({ id: single.id });
                else if (single.kind === "expansion") setEditingExpansion({ id: single.id });
                else setEditingFrame({ id: single.id });
            } else if (key === "f") {
                e.preventDefault();
                setTool(t => (t === "frame" ? null : "frame"));
            } else if (key === "v") {
                e.preventDefault();
                handleFlipVertical();
            } else if (e.key.startsWith("Arrow") && selection.some(item => item.kind !== "edge")) {
                e.preventDefault();
                const step = e.shiftKey ? MARKER_STEP : GRID;
                const dx = { ArrowLeft: -step, ArrowRight: step }[e.key] || 0;
                const dy = { ArrowUp: -step, ArrowDown: step }[e.key] || 0;
                const ids = {
                    atoms: selection.filter(i => i.kind === "atom").map(i => i.id),
                    frames: selection.filter(i => i.kind === "frame").map(i => i.id),
                    expansions: selection.filter(i => i.kind === "expansion").map(i => i.id),
                    labels: selection.filter(i => i.kind === "label").map(i => i.id),
                };
                dispatch({ type: "moveSelection", ids, dx, dy });
            } else if (key === "0") {
                e.preventDefault();
                handleResetView();
            } else if (key === "c") {
                e.preventDefault();
                handleCopy();
            }
        };
        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
    }, [selection, graph, editingEdge, editingLabel, editingFrame, editingExpansion, tool, handleCopy, handleDuplicate, handleFlipVertical, handleResetView]);

    const editedEdge = editingEdge && graph.edges[editingEdge.id];
    const editedLabel = editingLabel && (editingLabel.isNew ? editingLabel : graph.labels[editingLabel.id]);
    const editedFrame = editingFrame && graph.frames[editingFrame.id];
    const editedExpansion = editingExpansion && (graph.expansions || {})[editingExpansion.id];

    return (
        <div className="editor">
            <Navbar
                atomCount={atomCount}
                edgeCount={edgeCount}
                isEmpty={sheetEmpty}
                zoomLevel={view.zoom}
                onZoomIn={() => zoomBy(1.1)}
                onZoomOut={() => zoomBy(1 / 1.1)}
                onResetZoom={handleResetView}
                onSnapToGrid={() => dispatch({ type: "alignAll" })}
                onFlipVertical={handleFlipVertical}
            />
            <Sidebar onPlace={placeAtCentre} tool={tool} onTool={setTool} />
            <main className="stage">
                <div className="stage__caption">
                    <span>Figure sheet · keys, nodes and handles are editing marks and don't print</span>
                    <span>Origin at the centre · square = 4 × 8 LaTeX units · drag to select · Space+drag or scroll to pan</span>
                </div>
                <Canvas
                    graph={graph}
                    dispatch={dispatch}
                    selection={selection}
                    onSelect={setSelection}
                    view={view}
                    setView={setView}
                    onDropAtom={addAtomAt}
                    onEditEdge={(id, isNew) => setEditingEdge({ id, isNew })}
                    onEditMark={editMark}
                    tool={tool}
                    onFrameDrawn={() => setTool(null)}
                    onViewportResize={(next) => { sheetSize.current = next; }}
                />
            </main>
            <SheetPanel
                entries={entries}
                latex={latex}
                selection={selection}
                onSelect={setSelection}
                onEditItem={(entry) => {
                    if (entry.kind === "edge") setEditingEdge({ id: entry.id, isNew: false });
                    else editMark(entry.kind, entry.id);
                }}
                copyState={copyState}
                onCopy={handleCopy}
                onClear={handleClear}
                onExportJson={handleExportJson}
                onImportJson={handleImportJson}
                importError={importError}
                exportOptions={exportOptions}
                onChangeExportOptions={(patch) => setExportOptions(prev => ({ ...prev, ...patch }))}
                requirements={requirements}
            />
            <LinePropertiesDialog
                isOpen={!!editedEdge}
                initial={editedEdge || undefined}
                isNew={editingEdge ? editingEdge.isNew : true}
                onClose={() => setEditingEdge(null)}
                onSave={handleSaveEdge}
            />
            <LabelDialog
                isOpen={!!editedLabel}
                initial={editedLabel || undefined}
                isNew={!!(editingLabel && editingLabel.isNew)}
                onClose={() => setEditingLabel(null)}
                onSave={handleSaveLabel}
            />
            <FrameDialog
                isOpen={!!editedFrame}
                initial={editedFrame || undefined}
                onClose={() => setEditingFrame(null)}
                onSave={handleSaveFrame}
            />
            <ExpansionDialog
                isOpen={!!editedExpansion}
                initial={editedExpansion || undefined}
                onClose={() => setEditingExpansion(null)}
                onSave={handleSaveExpansion}
            />
            <Outlet />
        </div>
    );
}

export default Layout;
