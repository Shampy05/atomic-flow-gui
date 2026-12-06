/**
 * @fileoverview This file contains all the constants used in the application.
 * This is a good way to organize the code so that it is easy to import the
 * constants into other components.
 */

/**
 * @constant {Object} NODE_TYPES - object containing all the node types and
 * their values.
 * 
 * @property {string} TOP - top node type
 * @property {string} BOTTOM - bottom node type
 * @property {string} LEFT - left node type
 * @property {string} RIGHT - right node type
 * @property {string} BOTTOM_LEFT - bottom left node type
 * @property {string} BOTTOM_RIGHT - bottom right node type
 * @property {string} BOTTOM_MIDDLE - bottom middle node type
 * @property {string} TOP_LEFT - top left node type
 * @property {string} TOP_RIGHT - top right node type
 * @property {string} TOP_MIDDLE - top middle node type
 */
export const NODE_TYPES = {
    TOP: 'top',
    BOTTOM: 'bottom',
    LEFT: 'left',
    RIGHT: 'right',
    BOTTOM_LEFT: 'bottomLeft',
    BOTTOM_RIGHT: 'bottomRight',
    BOTTOM_MIDDLE: 'bottomMiddle',
    TOP_LEFT: 'topLeft',
    TOP_RIGHT: 'topRight',
    TOP_MIDDLE: 'topMiddle'
};

/**
 * @constant {Object} SHAPE_TYPES - object containing all the shape types and
 * their values.
 * 
 * @property {string} UPWARD_TRIANGLE - upward triangle shape type
 * @property {string} DOWNWARD_TRIANGLE - downward triangle shape type
 * @property {string} UPWARD_TRIANGLE_FILLED - upward triangle filled shape type
 * @property {string} DOWNWARD_TRIANGLE_FILLED - downward triangle filled shape type
 * @property {string} UPWARD_CURVED_LINE - upward curved line shape type
 * @property {string} DOWNWARD_CURVED_LINE - downward curved line shape type
 * @property {string} CIRCLE - circle shape type
 * @property {string} RIGHT_BULGE - right bulge shape type
 * @property {string} LEFT_BULGE - left bulge shape type
 * @property {string} S_CURVE - s-curve shape type
 * @property {string} INVERTED_S_CURVE - inverted s-curve shape type
 */
export const SHAPE_TYPES = {
    UPWARD_TRIANGLE: 'upwardTriangle',
    DOWNWARD_TRIANGLE: 'downwardTriangle',
    UPWARD_TRIANGLE_FILLED: 'upwardTriangleFilled',
    DOWNWARD_TRIANGLE_FILLED: 'downwardTriangleFilled',
    UPWARD_CURVED_LINE: 'upwardCurvedLine',
    DOWNWARD_CURVED_LINE: 'downwardCurvedLine',
    CIRCLE : 'circleFilled',
    BAR_DOWN: 'barDown',
    BAR_UP: 'barUp',
    VERTICAL_ELLIPSIS: 'verticalEllipsis',
    RIGHT_BULGE: 'right-bulge',
    LEFT_BULGE: 'left-bulge',
    S_CURVE: 's-curve',
    INVERTED_S_CURVE: 'inverted-s-curve',
    // ... other shape types
};

/**
 * @constant {Object} LATEX_COLORS - canonical LaTeX/Xy-pic colour names and
 * canvas swatch hexes, keyed by lowercase name. Includes the primary inks,
 * white (for masking legs on wide arcs), and dvips names used in the manual.
 */
export const LATEX_COLORS = {
    black: { latex: "Black", swatch: "#141414" },
    red: { latex: "Red", swatch: "#ff0000" },
    green: { latex: "Green", swatch: "#00a000" },
    blue: { latex: "Blue", swatch: "#0000ff" },
    yellow: { latex: "Yellow", swatch: "#ffff00" },
    white: { latex: "white", swatch: "#ffffff" },
    rawsienna: { latex: "RawSienna", swatch: "#8c3b19" },
    rubinered: { latex: "RubineRed", swatch: "#ed017d" },
    periwinkle: { latex: "Periwinkle", swatch: "#7977b8" },
    yelloworange: { latex: "YellowOrange", swatch: "#faa21a" },
    olivegreen: { latex: "OliveGreen", swatch: "#3c8031" },
    limegreen: { latex: "LimeGreen", swatch: "#8dc73e" },
    processblue: { latex: "ProcessBlue", swatch: "#00b0f0" },
    aquamarine: { latex: "Aquamarine", swatch: "#00b5be" },
    lavender: { latex: "Lavender", swatch: "#f49ec4" },
    springgreen: { latex: "SpringGreen", swatch: "#c6dc67" },
    darkorchid: { latex: "DarkOrchid", swatch: "#a4538a" },
};

/** @constant {Array} KNOWN_COLORS - non-default colour keys supported out of the box. */
export const KNOWN_COLORS = Object.keys(LATEX_COLORS).filter(key => key !== "black");

/** @constant {Array<string>} DVIPS_COLOR_NAMES - curated dvips/Xy-pic colour presets from the manual. */
export const DVIPS_COLOR_NAMES = Object.values(LATEX_COLORS)
    .map(c => c.latex)
    .filter(name => !["Black", "Red", "Green", "Blue", "Yellow", "white"].includes(name));

/**
 * Checks whether a string is a safe bare LaTeX colour identifier (no braces or
 * control characters).
 *
 * @param {string} name
 * @returns {boolean}
 */
export const isValidLatexColor = (name) => typeof name === "string" && /^[A-Za-z][A-Za-z0-9]*$/.test(name.trim());

/**
 * Resolves a colour name to its canonical LaTeX colour name (or preserves exact
 * casing for valid custom Xy-pic/dvips colour names), and its canvas hex swatch.
 *
 * @param {string} [color]
 * @returns {{ latex: string, swatch: string, isMask: boolean }}
 */
export const resolveLatexColor = (color) => {
    const raw = (color || "").trim();
    if (!raw) return { latex: "Black", swatch: LATEX_COLORS.black.swatch, isMask: false };
    const known = LATEX_COLORS[raw.toLowerCase()];
    if (known) return { ...known, isMask: known.latex === "white" };
    if (isValidLatexColor(raw)) return { latex: raw, swatch: "#3a403c", isMask: false };
    return { latex: "Black", swatch: LATEX_COLORS.black.swatch, isMask: false };
};

/**
 * @constant {string} DEFAULT_COLOR - default color of the shapes.
 */
export const DEFAULT_COLOR = "black";