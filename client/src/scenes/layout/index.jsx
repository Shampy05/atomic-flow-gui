import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Outlet } from "react-router-dom"
import Navbar from "components/Navbar";
import Sidebar from "components/Sidebar";
import SheetPanel from "components/SheetPanel";
import Canvas from "../canvas";
import { v4 as uuidv4 } from "uuid";
import { exportToLatex, latexEntries } from "../../latexExportLogic";
import { ATOM_SIZE, moveLineEnds } from "../../utils/UseCanvasDragAndDrop";

import {
    UpwardTriangle,
    DownwardTriangle,
    UpwardCurvedLine,
    DownwardCurvedLine,
    DownwardTriangleFilled,
    UpwardTriangleFilled,
    CircleFilled
} from "../../components/Shapes";

/**
 * SVGComponents is an object containing the SVG components.
 */
const SVGComponents = {
    upwardTriangle: UpwardTriangle,
    downwardTriangle: DownwardTriangle,
    upwardCurvedLine: UpwardCurvedLine,
    downwardCurvedLine: DownwardCurvedLine,
    downwardTriangleFilled: DownwardTriangleFilled,
    upwardTriangleFilled: UpwardTriangleFilled,
    circleFilled: CircleFilled
}

/**
 * SVGNodes is an object containing the nodes of the SVGs and their relative positions.
 */
const SVGNodes = {
    upwardTriangle: [{x: 0.5, y: 0.1}, {x: 0.9, y: 0.8}, {x: 0.1, y: 0.8}, {x: 0.5, y: 0.1}],
    downwardTriangle: [{x: 0.5, y: 0.9}, {x: 0.9, y: 0.2}, {x: 0.1, y: 0.2}, {x: 0.5, y: 0.9}],
    upwardCurvedLine: [{x: 0.2, y: 0.6}, {x: 0.8, y: 0.6}],
    downwardCurvedLine: [{x: 0.2, y: 0.4}, {x: 0.8, y: 0.4}],
    downwardTriangleFilled: [{x: 0.5, y: 0.9}, {x: 0.9, y: 0.2}, {x: 0.1, y: 0.2}, {x: 0.5, y: 0.9}],
    upwardTriangleFilled: [{x: 0.5, y: 0.1}, {x: 0.9, y: 0.8}, {x: 0.1, y: 0.8}, {x: 0.5, y: 0.1}],
    circleFilled: [{x: 0.5, y: 0.1}, {x: 0.5, y: 0.9}, {x: 0.5, y: 0.1}, {x: 0.5, y: 0.9}, {x: 0.5, y: 0.1}, {x: 0.5, y: 0.9}]
}

/** Grid spacing used for exported coordinates. */
const EXPORT_STEP = 100;

/**
 * The editor: top bar, atom palette, figure sheet, and the panel holding the
 * keyed index of placed atoms and the live LaTeX.
 *
 * @returns {JSX.Element} Layout
 */
const Layout = () => {
    const [, setMovingSVG] = useState(null);
    const [SVGs, setSVGs] = useState([]);
    const [lines, setLines] = useState([]);
    const [, setDraggedId] = useState(null);
    const [isDrawing, setIsDrawing] = useState(false);
    const [zoomLevel, setZoomLevel] = useState(1);
    const [selectedSVG, setSelectedSVG] = useState(null);
    const [sheetSize, setSheetSize] = useState({ width: 0, height: 0 });
    const [copiedLatex, setCopiedLatex] = useState(null);
    const [copyError, setCopyError] = useState(false);
    const copiedTimer = useRef(null);
    const [justCopied, setJustCopied] = useState(false);

    const step = 100 * zoomLevel;

    const latex = useMemo(() => exportToLatex(SVGs, lines), [SVGs, lines]);
    const entries = useMemo(() => latexEntries(SVGs, lines), [SVGs, lines]);
    const edgeCount = lines.filter(line => line.endNode).length;

    let copyState = "idle";
    if (copyError) copyState = "error";
    else if (copiedLatex !== null && copiedLatex !== latex) copyState = "stale";
    else if (justCopied) copyState = "copied";

    const handleZoomIn = () => setZoomLevel(prevZoom => prevZoom * 1.1);
    const handleZoomOut = () => setZoomLevel(prevZoom => prevZoom * 0.9);

    /**
     * Align to grid: move every atom so its centre sits on the nearest grid
     * point, carrying the ends of its edges with it.
     */
    const handleSnapToGrid = () => {
        if (!sheetSize.width) return;
        const cx = sheetSize.width / 2;
        const cy = sheetSize.height / 2;
        let nextLines = lines;
        const nextSVGs = SVGs.map(svg => {
            const midX = svg.position.x + svg.width / 2;
            const midY = svg.position.y + svg.height / 2;
            const snappedX = cx + Math.round((midX - cx) / EXPORT_STEP) * EXPORT_STEP;
            const snappedY = cy + Math.round((midY - cy) / EXPORT_STEP) * EXPORT_STEP;
            const position = { x: snappedX - svg.width / 2, y: snappedY - svg.height / 2 };
            nextLines = moveLineEnds(nextLines, svg.id, position);
            return { ...svg, position };
        });
        setSVGs(nextSVGs);
        setLines(nextLines);
    };

    /**
     * Add an atom to the sheet.
     *
     * @param {string} i - The shape type.
     * @param {object} position - Its top-left position on the sheet.
     */
    const addSVG = (i, position) => {
        const newSVG = {
            id: uuidv4(),
            position: position,
            component: SVGComponents[i],
            shapeType: i,
            lines: [],
            nodes: SVGNodes[i].map(node => ({ ...node, id: uuidv4(), svgPosition: position })),
            gridCoordinates: { x: null, y: null },
            width: ATOM_SIZE,
            height: ATOM_SIZE,
        };

        setSVGs((SVGs) => [...SVGs, newSVG]);
        return newSVG.id;
    };

    /**
     * Place an atom without dragging: at the centre of the sheet, stepped
     * along a diagonal so repeated placements don't stack exactly.
     */
    const placeAtCentre = (shapeType) => {
        if (!sheetSize.width) return;
        const offset = (SVGs.length % 6) * 24;
        const id = addSVG(shapeType, {
            x: sheetSize.width / 2 - ATOM_SIZE / 2 + offset,
            y: sheetSize.height / 2 - ATOM_SIZE / 2 + offset,
        });
        setSelectedSVG(id);
    };

    const handleCopy = useCallback(async () => {
        if (SVGs.length === 0 && lines.length === 0) return;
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
    }, [latex, SVGs.length, lines.length]);

    const handleClear = () => {
        setSVGs([]);
        setLines([]);
        setSelectedSVG(null);
        setCopiedLatex(null);
        setCopyError(false);
    };

    useEffect(() => () => clearTimeout(copiedTimer.current), []);

    // A new edit clears an earlier clipboard failure.
    useEffect(() => { setCopyError(false); }, [latex]);

    /** Esc deselects; C copies the LaTeX (except while typing in a field). */
    useEffect(() => {
        const onKey = (e) => {
            if (e.key === "Escape" && selectedSVG) setSelectedSVG(null);
            const tag = e.target && e.target.tagName;
            const typing = tag === "INPUT" || tag === "TEXTAREA" || (e.target && e.target.isContentEditable);
            if (!typing && !e.metaKey && !e.ctrlKey && !e.altKey && (e.key === "c" || e.key === "C")) {
                e.preventDefault();
                handleCopy();
            }
        };
        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
    }, [selectedSVG, handleCopy]);

    return (
        <div className="editor">
            <Navbar
                atomCount={SVGs.length}
                edgeCount={edgeCount}
                zoomLevel={zoomLevel}
                onZoomIn={handleZoomIn}
                onZoomOut={handleZoomOut}
                onSnapToGrid={handleSnapToGrid}
            />
            <Sidebar
                setDraggedId={setDraggedId}
                setMovingSVG={setMovingSVG}
                isDrawing={isDrawing}
                onPlace={placeAtCentre}
            />
            <main className="stage">
                <div className="stage__caption">
                    <span>Figure sheet · keys, nodes and handles are editing marks and don't print</span>
                    <span>Origin at the centre · one grid square per unit</span>
                </div>
                <Canvas
                    addSVG={addSVG}
                    SVGs={SVGs}
                    setSVGs={setSVGs}
                    setMovingSVG={setMovingSVG}
                    isDrawing={isDrawing}
                    setIsDrawing={setIsDrawing}
                    lines={lines}
                    setLines={setLines}
                    step={step}
                    zoomLevel={zoomLevel}
                    selectedSVG={selectedSVG}
                    setSelectedSVG={setSelectedSVG}
                    onDimensions={setSheetSize}
                />
            </main>
            <SheetPanel
                entries={entries}
                latex={latex}
                selectedSVG={selectedSVG}
                onSelect={setSelectedSVG}
                copyState={copyState}
                onCopy={handleCopy}
                onClear={handleClear}
            />
            <Outlet />
        </div>
    );
}

export default Layout;
