import {
    LATEX_MAP_UPWARD_TRIANGLE,
    LATEX_MAP_DOWNWARD_TRIANGLE,
    LATEX_MAP_UPWARD_TRIANGLE_FILLED,
    LATEX_MAP_DOWNWARD_TRIANGLE_FILLED,
    LATEX_MAP_UPWARD_CURVED_LINE,
    LATEX_MAP_DOWNWARD_CURVED_LINE,
    LATEX_MAP_CIRCLE,
} from "../latexMapping/latexMapping";

/**
 * @constant {Array} ATOMS - the atoms offered in the palette, in palette order.
 * Each entry names the shape type used on the canvas, a human-readable name,
 * and the bare macro the shape exports to before any edges are attached. The
 * macro is read from the LaTeX mapping so the palette can never disagree with
 * the export.
 */
export const ATOMS = [
    { id: "upwardTriangle", name: "Upward triangle", macro: LATEX_MAP_UPWARD_TRIANGLE.upwardTriangle },
    { id: "downwardTriangle", name: "Downward triangle", macro: LATEX_MAP_DOWNWARD_TRIANGLE.downwardTriangle },
    { id: "upwardTriangleFilled", name: "Upward, filled", macro: LATEX_MAP_UPWARD_TRIANGLE_FILLED.upwardTriangleFilled },
    { id: "downwardTriangleFilled", name: "Downward, filled", macro: LATEX_MAP_DOWNWARD_TRIANGLE_FILLED.downwardTriangleFilled },
    { id: "upwardCurvedLine", name: "Upward curve", macro: LATEX_MAP_UPWARD_CURVED_LINE.upwardCurvedLine },
    { id: "downwardCurvedLine", name: "Downward curve", macro: LATEX_MAP_DOWNWARD_CURVED_LINE.downwardCurvedLine },
    { id: "circleFilled", name: "Filled circle", macro: LATEX_MAP_CIRCLE.circleFilled },
];

/**
 * @constant {Object} ATOM_NAMES - human-readable names keyed by shape type,
 * including the edge curvatures that export as their own macros.
 */
export const ATOM_NAMES = {
    ...Object.fromEntries(ATOMS.map(atom => [atom.id, atom.name])),
    "left-bulge": "Edge, left bulge",
    "right-bulge": "Edge, right bulge",
    "s-curve": "Edge, S-curve",
    "inverted-s-curve": "Edge, inverted S-curve",
};

/**
 * Returns the key letter for the nth placed item: A..Z, then AA, AB, ...
 *
 * @param {number} index - zero-based position on the sheet
 * @returns {string} the key
 */
export const keyFor = (index) => {
    let key = "";
    let n = index;
    do {
        key = String.fromCharCode(65 + (n % 26)) + key;
        n = Math.floor(n / 26) - 1;
    } while (n >= 0);
    return key;
};
