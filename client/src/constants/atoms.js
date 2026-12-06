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
 * including the edge macros (keyed `edge-` plus their edgeKind), frames and
 * labels.
 */
export const ATOM_NAMES = {
    ...Object.fromEntries(ATOMS.map(atom => [atom.id, atom.name])),
    "edge-segment": "Edge",
    "edge-jump": "Edge, jump",
    "edge-curl-left": "Edge, curl left",
    "edge-curl-right": "Edge, curl right",
    "edge-crossing": "Edges, crossing",
    "frame": "Frame",
    "frame-shaded": "Frame, shaded",
    "label-left": "Label, left of point",
    "label-right": "Label, right of point",
};

/**
 * @constant {Array} MARKS - the palette's frames and labels, which are drawn
 * or placed freely rather than joined by edges. A frame entry arms the frame
 * tool (drag on the sheet to draw one); the label entry is placed like an atom.
 */
export const MARKS = [
    { id: "frame", name: "Frame", macro: "\\affr", hint: "drag on the sheet" },
    { id: "frameShaded", name: "Shaded frame", macro: "\\affrb", hint: "drag on the sheet" },
    { id: "label", name: "Label", macro: "\\afll", hint: "" },
];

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
