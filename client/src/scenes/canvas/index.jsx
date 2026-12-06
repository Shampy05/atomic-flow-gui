import React, {useCallback, useEffect, useRef, useState} from 'react';
import * as d3 from "d3";
import Grid from "../grid";
import Line from "../../components/Lines/LineComponent"
import ShapeComponent from "../../components/Shapes/ShapeComponent";
import useCanvasDragAndDrop from "../../utils/UseCanvasDragAndDrop";
import { keyFor } from "../../constants/atoms";

/**
 * The figure sheet. It renders the placed atoms and edges on a white sheet
 * that matches the printed figure, handles dropping atoms from the palette,
 * drawing edges between nodes, and selecting atoms.
 *
 * @param {object} props
 * @param {function} props.addSVG - Function to add an SVG to the canvas.
 * @param {array} props.SVGs - Array of SVGs on the canvas.
 * @param {function} props.setSVGs - Function to set the SVGs on the canvas.
 * @param {number} props.step - Grid step size.
 * @param {boolean} props.isDrawing - Whether an edge is currently being drawn.
 * @param {function} props.setIsDrawing - Function to set whether an edge is currently being drawn.
 * @param {array} props.lines - Array of lines on the canvas.
 * @param {function} props.setLines - Function to set the lines on the canvas.
 * @param {number} props.zoomLevel - Zoom level of the canvas.
 * @param {string|null} props.selectedSVG - ID of the selected atom.
 * @param {function} props.setSelectedSVG - Selects an atom (or null to deselect).
 * @param {function} props.onDimensions - Receives the sheet's measured size.
 *
 * @returns {JSX.Element} Canvas
 */
const Canvas = ({ addSVG, SVGs, setSVGs, step, isDrawing, setIsDrawing, lines, setLines, zoomLevel, selectedSVG, setSelectedSVG, onDimensions }) => {
    const svgRef = useRef();
    const canvasRef = useRef(null);
    const [, setStartPosition] = useState({x: 0, y: 0});
    const [allNodes, setAllNodes] = useState([]);
    const [isLineDialogOpen, setIsLineDialogOpen] = useState(false);
    const [canvasDimensions, setCanvasDimensions] = useState({ width: 0, height: 0 });
    const [isLineDrawn, setIsLineDrawn] = useState(false);

    /**
     * Measure the sheet once it is laid out. Grid coordinates (and therefore
     * the exported positions) are measured from its centre.
     */
    useEffect(() => {
        if (canvasRef.current) {
            const dimensions = {
                width: canvasRef.current.clientWidth,
                height: canvasRef.current.clientHeight
            };
            setCanvasDimensions(dimensions);
            if (onDimensions) onDimensions(dimensions);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    /**
     * Open the edge dialog when a drag ends.
     */
    const handleDragEnd = useCallback(() => {
        setIsLineDialogOpen(true);
    }, []);

    /**
     * Clicking empty sheet deselects.
     */
    const handleCanvasClick = () => {
        setSelectedSVG(null);
    };

    useCanvasDragAndDrop(canvasRef, addSVG, setSVGs, setLines, handleDragEnd);

    /**
     * Start drawing an edge when the pointer goes down on a node.
     */
    const handleMouseDown = (event) => {
        if (!event.target.classList.contains('node')) {
            return;
        }

        setIsDrawing(true);
        const point = d3.pointer(event);
        setLines(prev => [...prev, {
            start: { x: point[0], y: point[1] },
            end: { x: point[0], y: point[1] },
            color: "black",
            leftText: "",
            rightText: ""
        }]);
    }

    /**
     * Follow the pointer with the free end of the edge being drawn.
     */
    const handleMouseMove = (event) => {
        if (!isDrawing) return;
        const point = d3.pointer(event);
        setLines(prev => {
            const lines = [...prev];
            const lastLineIndex = lines.length - 1;
            if (lastLineIndex >= 0) {
                lines[lastLineIndex] = {
                    ...lines[lastLineIndex],
                    end: {x: point[0], y: point[1]},
                };
            }
            return lines;
        });
    }

    /**
     * Finish drawing; open the edge dialog when an edge was being drawn.
     */
    const handleMouseUp = () => {
        setIsDrawing(false);
        if (isDrawing) {
            setIsLineDialogOpen(true);
        }
    }

    /**
     * Delete or Backspace removes the selected atom and every edge attached to
     * it. Keys typed into a text field are left alone.
     */
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key !== "Delete" && e.key !== "Backspace") return;
            const tag = e.target && e.target.tagName;
            if (tag === "INPUT" || tag === "TEXTAREA" || (e.target && e.target.isContentEditable)) return;
            if (!selectedSVG) return;

            e.preventDefault();
            setSVGs(SVGs.filter(svg => svg.id !== selectedSVG));
            setLines(lines.filter(line =>
                !(line.startNode && line.startNode.svgId === selectedSVG) &&
                !(line.endNode && line.endNode.svgId === selectedSVG)
            ));
            setSelectedSVG(null);
        };

        document.addEventListener("keydown", handleKeyDown);
        return () => document.removeEventListener("keydown", handleKeyDown);
    }, [selectedSVG, SVGs, lines, setSVGs, setLines, setSelectedSVG]);

    /** Atoms joined to the selected atom by an edge stay at full strength. */
    const connected = new Set();
    if (selectedSVG) {
        connected.add(selectedSVG);
        lines.forEach(line => {
            const a = line.startNode && line.startNode.svgId;
            const b = line.endNode && line.endNode.svgId;
            if (a === selectedSVG && b) connected.add(b);
            if (b === selectedSVG && a) connected.add(a);
        });
    }

    return (
        <div ref={canvasRef} className="sheet" aria-label="Figure sheet">
            {SVGs.length === 0 && (
                <div className="sheet-empty">
                    <div className="sheet-empty__body">
                        <h2>Start your flow</h2>
                        <ol>
                            <li>Drag an atom from the Atoms list onto the sheet.</li>
                            <li>Drag from one atom's node to another's to draw an edge, then set its colour, labels and line style.</li>
                            <li>Drag an edge's handles to bend it. The LaTeX panel updates as you go.</li>
                        </ol>
                    </div>
                </div>
            )}
            {SVGs.map((SVG, index) => {
                const step = 100;
                // Calculate the middle point of each SVG
                const middleX = SVG.position.x + (SVG.width / 2);
                const middleY = SVG.position.y + (SVG.height / 2);

                // Convert the middle point to grid coordinates
                const centerX = canvasDimensions.width / 2;
                const centerY = canvasDimensions.height / 2;

                const translatedX = middleX - centerX;
                const translatedY = middleY - centerY;

                const gridX = translatedX / step;
                const gridY = -translatedY / step;

                const roundedGridX = Math.round(gridX);
                const roundedGridY = Math.round(gridY);
                return (
                    <ShapeComponent
                    SVG={SVG}
                    keyLabel={keyFor(index)}
                    receded={!!selectedSVG && !connected.has(SVG.id)}
                    setSVGs={setSVGs}
                    gridPosition={{ x: roundedGridX, y: roundedGridY }}
                    selected={selectedSVG === SVG.id}
                    select={setSelectedSVG}
                    setIsDrawing={setIsDrawing}
                    isDrawing={isDrawing}
                    setLines={setLines}
                    step={step}
                    isLineDrawn={isLineDrawn}
                    setIsLineDrawn={setIsLineDrawn}
                    lines={lines}
                    setStartPosition={setStartPosition}
                    setIsLineDialogOpen={setIsLineDialogOpen}
                    svgPosition={SVG.position}
                    allNodes={allNodes}
                    setAllNodes={setAllNodes}
                    canvasDimensions={canvasDimensions}
                    key={SVG.id}
                />
                )
            })}
            <Grid height={canvasDimensions.height} width={canvasDimensions.width} zoomLevel={zoomLevel} step={step} showLabels={SVGs.length > 0}/>
            <svg
                ref={svgRef}
                style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onClick={handleCanvasClick}
            >
                <Line
                    lines={lines}
                    setLines={setLines}
                    isLineDialogOpen={isLineDialogOpen}
                    setIsLineDialogOpen={setIsLineDialogOpen}
                    canvasDimensions={canvasDimensions}
                    setSVGs={setSVGs}
                    selectedSVG={selectedSVG}
                />
            </svg>
        </div>
    );
}

export default Canvas;
