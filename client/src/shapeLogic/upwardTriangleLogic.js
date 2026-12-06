import { NODE_TYPES, SHAPE_TYPES } from "../constants";

/**
 * @function getConnectedNodeTypeForSVG
 * This function returns the type of the node by which the line attaches to
 * this SVG (not the node at the line's other end). If the line does not
 * touch the SVG, it returns null.
 *
 * @param {Object} line - line object
 * @param {Object} SVG - SVG object
 *
 * @returns {string|null} The node type on this SVG.
 */
const getConnectedNodeTypeForSVG = (line, SVG) => {
    if (line.startNode && line.startNode.svgId === SVG.id) {
        return line.startNode.type;
    } else if (line.endNode && line.endNode.svgId === SVG.id) {
        return line.endNode.type;
    }
    return null;
}

/**
 * @function upwardTriangleLogic
 * This function returns the shape type of the upward triangle based on the
 * connected lines. If the upward triangle is not connected to any line, it
 * returns the default upward triangle shape type. The shape type is used to
 * determine the shape of the upward triangle.
 *
 * @param {Object} SVG - SVG object
 * @param {Array} connectedLines - array of connected line objects
 *
 * @returns {string} The shape type of the upward triangle.
 */
export const upwardTriangleLogic = (SVG, connectedLines) => {
    const lineAt = {};

    connectedLines.forEach(line => {
        const nodeType = getConnectedNodeTypeForSVG(line, SVG);
        if (nodeType) lineAt[nodeType] = line;
    });

    const top = lineAt[NODE_TYPES.TOP];
    const bottomLeft = lineAt[NODE_TYPES.BOTTOM_LEFT];
    const bottomRight = lineAt[NODE_TYPES.BOTTOM_RIGHT];
    const bottomMiddle = lineAt[NODE_TYPES.BOTTOM_MIDDLE];

    if (top) {
        if (bottomLeft && bottomRight) {
            return 'upwardTriangleWithThreeLines';
        } else {
            return 'upwardTriangleWithTopLine';
        }
    }
    if (bottomLeft && bottomRight) {
        return 'upwardTriangleWithBottomTwoLines';
    }
    if (bottomMiddle && !bottomLeft && !bottomRight) {
        return 'upwardTriangleWithBottomLine';
    }

    return SHAPE_TYPES.UPWARD_TRIANGLE;
}
