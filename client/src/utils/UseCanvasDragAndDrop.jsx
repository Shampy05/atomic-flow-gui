import { useDrop } from "react-dnd";

const CANVAS_SCALE_X = 2.2399307250976563;
const CANVAS_SCALE_Y = 2.2399307250976563;

/** Rendered size of a placed atom in pixels (7rem). */
export const ATOM_SIZE = 112;

/**
 * Moves an atom to a new position and drags the ends of its edges with it.
 *
 * @param {Array} lines - all lines
 * @param {string} svgId - the atom being moved
 * @param {object} position - its new top-left position
 * @returns {Array} the updated lines
 */
export const moveLineEnds = (lines, svgId, position) => lines.map(line => {
    let next = line;
    if (line.startNode && line.startNode.svgId === svgId) {
        next = { ...next, start: { x: position.x + line.startNode.x * CANVAS_SCALE_X, y: position.y + line.startNode.y * CANVAS_SCALE_Y } };
    }
    if (line.endNode && line.endNode.svgId === svgId) {
        next = { ...next, end: { x: position.x + line.endNode.x * CANVAS_SCALE_X, y: position.y + line.endNode.y * CANVAS_SCALE_Y } };
    }
    return next;
});

const useCanvasDragAndDrop = (canvasRef, addSVG, setSVGs, setLines, handleDragEnd) => {

    const calculatePosition = (dropOffset, canvasOffset) => ({
        x: dropOffset.x - canvasOffset.x,
        y: dropOffset.y - canvasOffset.y,
    });

    const updateLinesWithPosition = (item, position) => {
        setSVGs(prev => prev.map(svg =>
            svg.id === item.id
                ? {...svg, position: position}
                : svg
        ));

        setLines(prev => prev.map(line => {
            if (line.startNode && line.startNode.svgId === item.id) {
                return {
                    ...line,
                    start: {
                        x: position.x + (line.startNode.x * CANVAS_SCALE_X),
                        y: position.y + (line.startNode.y * CANVAS_SCALE_Y),
                    },
                };
            }
            if (line.endNode && line.endNode.svgId === item.id) {
                return {
                    ...line,
                    end: {
                        x: position.x + (line.endNode.x * CANVAS_SCALE_X),
                        y: position.y + (line.endNode.y * CANVAS_SCALE_Y),
                    },
                };
            }
            return line;
        }));
    }

    const [, drop] = useDrop(() => ({
        accept: "svg",
        drop: (item, monitor) => {
            const canvasOffset = canvasRef.current.getBoundingClientRect();

            if (item.onCanvas) {
                // Moving a placed atom keeps the point where it was grabbed.
                const position = calculatePosition(monitor.getSourceClientOffset(), canvasOffset);
                updateLinesWithPosition(item, position);
            } else {
                // A new atom from the palette lands centred under the pointer.
                const pointer = monitor.getClientOffset();
                const centred = { x: pointer.x - ATOM_SIZE / 2, y: pointer.y - ATOM_SIZE / 2 };
                addSVG(item.id, calculatePosition(centred, canvasOffset));
            }
        },
        end: handleDragEnd
    }));

    // Attach the drop handler to the canvasRef
    drop(canvasRef);

    // If there are any other functionalities, you can add them here
}

export default useCanvasDragAndDrop;
