import { SVG_VARIATION_LOGIC } from "./shapeLogic";
import {
    LATEX_MAP_UPWARD_TRIANGLE,
    LATEX_MAP_DOWNWARD_TRIANGLE,
    LATEX_MAP_UPWARD_TRIANGLE_FILLED,
    LATEX_MAP_DOWNWARD_TRIANGLE_FILLED,
    LATEX_MAP_UPWARD_CURVED_LINE,
    LATEX_MAP_DOWNWARD_CURVED_LINE,
    LATEX_MAP_CIRCLE,
    LATEX_MAP_MARKS
} from "./latexMapping/latexMapping";
import {
    getLineDetails,
    adjustLatexCommandForLineType,
    doesLineConnectToSVG
} from "./utils/latexUtilities";

/**
 * @constant MACRO_PORTS
 * For each atom variant, the ports whose edges the macro draws, in the order
 * its arguments take them (Virginia Lake manual, section 6). Each edge gives
 * two label arguments (left, right) and, in the coloured variant, one colour.
 * Couplings list the two side edges left then right, then the stem: e.g.
 * \afcu abcdef labels the lower-left edge a|b, the lower-right edge c|d and
 * the top edge e|f.
 */
const MACRO_PORTS = {
    upwardTriangleWithThreeLines: ['bottomLeft', 'bottomRight', 'top'],
    upwardTriangleWithTopLine: ['top'],
    upwardTriangleWithBottomTwoLines: ['bottomLeft', 'bottomRight'],
    upwardTriangleWithBottomLine: ['bottomMiddle'],
    downwardTriangleWithThreeLines: ['topLeft', 'topRight', 'bottom'],
    downwardTriangleWithTopLine: ['topMiddle'],
    downwardTriangleWithTwoTopLines: ['topLeft', 'topRight'],
    downwardTriangleWithBottomLine: ['bottom'],
    upwardTriangleFilledWithThreeLines: ['bottomLeft', 'bottomRight', 'top'],
    upwardTriangleFilledWithTopLine: ['top'],
    upwardTriangleFilledWithBottomTwoLines: ['bottomLeft', 'bottomRight'],
    upwardTriangleFilledWithBottomLine: ['bottomMiddle'],
    downwardTriangleFilledWithThreeLines: ['topLeft', 'topRight', 'bottom'],
    downwardTriangleFilledWithTopLine: ['topMiddle'],
    downwardTriangleFilledWithTwoTopLines: ['topLeft', 'topRight'],
    downwardTriangleFilledWithBottomLine: ['bottom'],
    upwardCurvedLineWithBothLines: ['left', 'right'],
    downwardCurvedLineWithBothLines: ['left', 'right'],
    circleWithBottomLine: ['bottom'],
    circleWithTopLine: ['top'],
    circleWithTopTwoLinesAndBottomLine: ['topLeft', 'topRight', 'bottom'],
    circleWithBottomTwoLinesAndTopLine: ['bottomLeft', 'bottomRight', 'top'],
    circleWithTopTwoLines: ['topLeft', 'topRight'],
    circleWithBottomTwoLines: ['bottomLeft', 'bottomRight'],
};

/**
 * @constant MACRO_NAMES
 * The macro for each atom variant that has edges, without its c, x or X
 * suffix (Virginia Lake manual, section 6).
 */
const MACRO_NAMES = {
    upwardTriangleWithThreeLines: 'afcu',
    upwardTriangleWithTopLine: 'afwu',
    upwardTriangleWithBottomTwoLines: 'afcun',
    upwardTriangleWithBottomLine: 'afau',
    downwardTriangleWithTopLine: 'afad',
    downwardTriangleWithThreeLines: 'afcd',
    downwardTriangleWithTwoTopLines: 'afcdn',
    downwardTriangleWithBottomLine: 'afwd',
    upwardTriangleFilledWithThreeLines: 'afcus',
    upwardTriangleFilledWithTopLine: 'afwus',
    upwardTriangleFilledWithBottomTwoLines: 'afcusn',
    upwardTriangleFilledWithBottomLine: 'afaus',
    downwardTriangleFilledWithTopLine: 'afads',
    downwardTriangleFilledWithThreeLines: 'afcds',
    downwardTriangleFilledWithTwoTopLines: 'afcdsn',
    downwardTriangleFilledWithBottomLine: 'afwds',
    upwardCurvedLineWithBothLines: 'afiu',
    downwardCurvedLineWithBothLines: 'afid',
    circleWithBottomLine: 'afdd',
    circleWithTopLine: 'afdu',
    circleWithTopTwoLinesAndBottomLine: 'afcdd',
    circleWithBottomTwoLinesAndTopLine: 'afcud',
    circleWithTopTwoLines: 'afcddn',
    circleWithBottomTwoLines: 'afcudn',
};

/** Colour named for an uncoloured edge when its neighbours are coloured. */
const DEFAULT_COLOR_ARG = '{Black}';

/**
 * @function lineAtPort
 * Finds the connected line attached to the component at a given port.
 *
 * @param {Array} connectedLines - lines touching the component
 * @param {Object} SVG - the component
 * @param {string} port - port (node type) on the component
 *
 * @returns {Object|undefined} the line
 */
const lineAtPort = (connectedLines, SVG, port) => connectedLines.find(line =>
    (line.startNode && line.startNode.svgId === SVG.id && line.startNode.type === port) ||
    (line.endNode && line.endNode.svgId === SVG.id && line.endNode.type === port));

/**
 * @function carriesLabels
 * Whether this atom's stub at `port` prints the edge's labels. Both atoms an
 * edge joins draw a stub of it; only the end toExportModel marks as
 * `labelledEnd` prints them, so they appear once. A line without the mark
 * (built by hand) labels every stub.
 *
 * @param {Object} line
 * @param {Object} SVG
 * @param {string} port
 *
 * @returns {boolean}
 */
const carriesLabels = (line, SVG, port) => {
    if (line.labelledEnd === null) return false;
    return !line.labelledEnd || (SVG && line.labelledEnd.svgId === SVG.id && line.labelledEnd.type === port);
};

/**
 * @function buildLatexForShape
 * This function returns the LaTeX command for the shape based on the shape type
 * and connected lines. If the shape type is not found, it returns an empty
 * string. The LaTeX command is used to render the shape in LaTeX.
 *
 * Labels and colours are taken from the edges the macro draws, in its
 * argument order (MACRO_PORTS), not in the order the edges were drawn. When
 * any of those edges is coloured, every edge gets a colour argument, so the
 * coloured macro always receives one colour per edge.
 *
 * @param {string} shapeType - shape type
 * @param {Array} connectedLines - array of connected line objects
 * @param {Object} SVG - the component the macro is for
 *
 * @returns {string} The LaTeX command for the shape.
 */
const buildLatexForShape = (shapeType, connectedLines, SVG) => {
    const ports = MACRO_PORTS[shapeType] || [];

    /**
     * @array lineDetails
     * The details (labels, colour, line type) of each edge the macro draws,
     * in argument order. A port with no plain edge contributes empty labels.
     */
    const lineDetails = ports.map(port => {
        const line = lineAtPort(connectedLines, SVG, port);
        if (!line) return { label: '{}{}', color: '', lineType: 'single' };
        const details = getLineDetails(line);
        return carriesLabels(line, SVG, port) ? details : { ...details, label: '{}{}' };
    });

    const labels = lineDetails.map(detail => detail.label).join('');
    const colors = lineDetails.some(detail => detail.color)
        ? lineDetails.map(detail => detail.color || DEFAULT_COLOR_ARG).join('')
        : '';

    /**
     * baseCommand is the macro and its arguments. An atom with edges takes
     * its macro from MACRO_NAMES, plus:
     * - x (widened legs) or X (widened, long legs) and the {m}{n} ratio after
     *   the labels, when toExportModel widened it (SVG.widen)
     * - c and one colour per edge after everything else, when coloured
     * e.g. \afcuxc abcdef21{Red}{Black}{Black}. A naked atom (no edges) takes
     * its macro from the LATEX_MAP tables.
     */
    let baseCommand;
    const name = MACRO_NAMES[shapeType];
    if (name) {
        const widen = SVG && SVG.widen;
        const size = widen ? (widen.long ? 'X' : 'x') : '';
        const ratio = widen ? sizeArg(widen.m) + sizeArg(widen.n) : '';
        baseCommand = `${name}${size}${colors ? 'c' : ''} ${labels}${ratio}${colors}`;
    } else {
        baseCommand =
            LATEX_MAP_UPWARD_TRIANGLE[shapeType]
            || LATEX_MAP_DOWNWARD_TRIANGLE[shapeType]
            || LATEX_MAP_UPWARD_TRIANGLE_FILLED[shapeType]
            || LATEX_MAP_DOWNWARD_TRIANGLE_FILLED[shapeType]
            || LATEX_MAP_UPWARD_CURVED_LINE[shapeType]
            || LATEX_MAP_DOWNWARD_CURVED_LINE[shapeType]
            || LATEX_MAP_CIRCLE[shapeType]
            || LATEX_MAP_MARKS[shapeType]
            || '';
    }

    // The double (capitalised) macro draws every edge double, so use it only
    // when every edge the macro draws is double.
    const lineType = lineDetails.length > 0 && lineDetails.every(detail => detail.lineType === 'double')
        ? 'double'
        : 'single';

    return adjustLatexCommandForLineType(baseCommand, lineType);
}

/**
 * @function sizeArg
 * Formats a size argument: a single digit as is, anything else in braces
 * (\\afjr 28, \\afv {12}).
 *
 * @param {number} n
 *
 * @returns {string}
 */
const sizeArg = (n) => {
    const value = Math.round(n * 100) / 100 + 0;
    return Number.isInteger(value) && value >= 0 && value <= 9 ? `${value}` : `{${value}}`;
};

/** Distances below this (in \\af units) count as zero. */
const EPSILON = 0.01;

/**
 * @function edgeKind
 * Which macro draws an edge between the stub ends in `line.ends`, if any.
 * The atoms draw each edge's stubs; this macro bridges what's left.
 *
 * - 'ellipse': a dotted edge, drawn as a dotted half ellipse (ellipseMacro)
 * - 'curl-left' / 'curl-right': the edge bulges past both ends
 * - 'segment': the stub ends are one above the other, joined by \\afv
 * - 'jump': the stub ends are offset sideways (an S-curve always is a jump)
 * - null: the stubs already meet, or the line has no stub ends
 *
 * @param {Object} line - an edge from toExportModel
 *
 * @returns {'ellipse'|'curl-left'|'curl-right'|'segment'|'jump'|null}
 */
export const edgeKind = (line) => {
    if (!Array.isArray(line.ends)) return null;
    const [a, b] = line.ends;
    const dx = Math.abs(a.x - b.x);
    const dy = Math.abs(a.y - b.y);
    if (line.type === 'dotted') return dx > EPSILON || dy > EPSILON ? 'ellipse' : null;
    if (line.curvature === 'left-bulge') return 'curl-left';
    if (line.curvature === 'right-bulge') return 'curl-right';
    if (line.curvature === 's-curve' || line.curvature === 'inverted-s-curve' || dx > EPSILON) return 'jump';
    return dy > EPSILON ? 'segment' : null;
}

/**
 * @function buildEdgeMacro
 * The macro that bridges an edge's stub ends (virginialake.sty, "vertical
 * junctions" and "curved junctions"):
 *
 * - a segment is \\afv {length}, the vertical distance between the ends.
 * - a curl is \\afcl or \\afcr {width}{height}: the height is the vertical
 *   distance between the ends and the curl bows width/2 to the side. Both
 *   are whole numbers, since the package multiplies by them.
 * - a jump is {width}{height}, the ends' horizontal and vertical distance:
 *   \\afjl falls to the right, \\afjr rises to the right.
 *
 * None of them take labels (the atoms' stubs carry those). A coloured edge
 * takes the c variant and its colour; a double edge takes the capitalised
 * macro (\\afV, \\afJl, \\afCr).
 *
 * @param {Object} line - an edge from toExportModel
 *
 * @returns {string} the macro and its arguments, e.g. `afjrc 48{Red}`, or ''
 * when the edge needs none
 */
export const buildEdgeMacro = (line) => {
    const kind = edgeKind(line);
    if (!kind) return '';
    const [a, b] = line.ends;
    const height = Math.abs(a.y - b.y);
    const { label, color, lineType } = getLineDetails(line);

    let command;
    let args;
    if (kind === 'curl-left' || kind === 'curl-right') {
        command = kind === 'curl-left' ? 'afcl' : 'afcr';
        args = sizeArg(Math.max(1, Math.round(2 * (line.bulge || 0)))) + sizeArg(Math.round(height));
    } else if (kind === 'segment') {
        const hasLabels = Boolean((line.leftText || '').trim() || (line.rightText || '').trim());
        const onSegment = hasLabels && (line.labelledEnd === null || line.labelPosition === 'top' || line.labelPosition === 'bottom');
        if (onSegment) {
            command = line.labelPosition === 'bottom' ? 'afvu' : 'afvd';
            args = sizeArg(height) + label;
        } else {
            command = 'afv';
            args = sizeArg(height);
        }
    } else {
        const jump = jumpOf(line);
        command = jump.side === 'l' ? 'afjl' : 'afjr';
        args = sizeArg(jump.width) + sizeArg(jump.height);
    }
    if (color) command += 'c';

    return adjustLatexCommandForLineType(`${command} ${args}${color}`, lineType);
}

/**
 * @function ellipseMacro
 * A dotted edge's entry: xy-pic's half ellipse between its two ends,
 * `(x1,y1);(x2,y2),{\\ellipse_{.}}`. The ellipse bows to the left of the
 * way from the first point to the second (the `_` side, as in the manual's
 * traced flows), so the ends are written in whichever order puts the edge's
 * own bulge (its midpoint, `mid`) on that side. Unlike the other edge
 * macros it isn't placed with `*`, and takes no colour or labels.
 *
 * @param {Object} line - an edge from toExportModel
 *
 * @returns {string} e.g. `(0,16);(4,16),{\\ellipse_{.}}`
 */
export const ellipseMacro = (line) => {
    let [a, b] = line.ends;
    const m = line.mid || { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    // Positive when m is to the left of a→b (y up).
    const cross = (b.x - a.x) * (m.y - a.y) - (b.y - a.y) * (m.x - a.x);
    if (cross < 0) [a, b] = [b, a];
    const point = (p) => `(${Math.round(p.x * 100) / 100 + 0},${Math.round(p.y * 100) / 100 + 0})`;
    return `${point(a)};${point(b)},{\\ellipse_{.}}`;
};

/**
 * @function jumpOf
 * A jump's side ('l' for \\afjl, falling to the right; 'r' for \\afjr, rising
 * to the right) and its width and height between the stub ends.
 *
 * @param {Object} line - an edge from toExportModel
 *
 * @returns {{side: 'l'|'r', width: number, height: number}}
 */
const jumpOf = (line) => {
    const [a, b] = line.ends;
    const [upper, lower] = a.y >= b.y ? [a, b] : [b, a];
    return { side: upper.x <= lower.x ? 'l' : 'r', width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) };
};

/**
 * @function buildCrossingMacro
 * One macro for two jumps that cross: same centre and size, one falling and
 * one rising (virginialake.sty, "curved junctions"). Two edges drawn straight
 * on the sheet take \\afcx, the crossing with diagonal strands; otherwise
 * \\afex, which is exactly \\afjl and \\afjr overlaid. Colours go falling
 * strand first. \\afcx multiplies by its sizes, so it needs whole numbers.
 *
 * @param {Object} falling - the \\afjl edge
 * @param {Object} rising - the \\afjr edge
 *
 * @returns {string|null} e.g. `afcx 48`, or null when no single macro fits
 * (mixed single and double edges, or double bent edges: there is no \\afEx)
 */
const buildCrossingMacro = (falling, rising) => {
    const details = [getLineDetails(falling), getLineDetails(rising)];
    const { width, height } = jumpOf(falling);
    const straight = falling.curvature === 'straight' && rising.curvature === 'straight'
        && Number.isInteger(width) && Number.isInteger(height);
    const double = details.every(detail => detail.lineType === 'double');
    if (details[0].lineType !== details[1].lineType || (double && !straight)) return null;

    const colors = details.some(detail => detail.color)
        ? details.map(detail => detail.color || DEFAULT_COLOR_ARG).join('')
        : '';
    const command = (straight ? 'afcx' : 'afex') + (colors ? 'c' : '');
    return adjustLatexCommandForLineType(`${command} ${sizeArg(width)}${sizeArg(height)}${colors}`, double ? 'double' : 'single');
};

/**
 * @function crossings
 * Pairs up jumps that cross (see buildCrossingMacro), in line order.
 *
 * @param {Array} lines
 *
 * @returns {Map} line id → { macro } for the first line of each pair, and
 * → { merged: true } for the second
 */
const crossings = (lines) => {
    const pairs = new Map();
    const open = new Map();
    lines.filter(line => edgeKind(line) === 'jump').forEach(line => {
        const jump = jumpOf(line);
        if (jump.width <= EPSILON) return;
        const key = `${line.gridCoordinates.x},${line.gridCoordinates.y},${jump.width},${jump.height}`;
        const waiting = open.get(key);
        if (waiting && jumpOf(waiting).side !== jump.side) {
            const [falling, rising] = jump.side === 'r' ? [waiting, line] : [line, waiting];
            const macro = buildCrossingMacro(falling, rising);
            if (macro) {
                pairs.set(waiting.id, { macro });
                pairs.set(line.id, { merged: true });
                open.delete(key);
                return;
            }
        }
        if (!waiting) open.set(key, line);
    });
    return pairs;
};

/**
 * @function positioned
 * Places a macro at a coordinate, writing exactly one backslash before it
 * (commands arrive both with and without one).
 *
 * @param {{x:number, y:number}} coordinates
 * @param {string} command
 *
 * @returns {string} e.g. `(1,-2)*{\afwu {}{}}`
 */
const positioned = (coordinates, command) =>
    `(${coordinates.x},${coordinates.y})*{\\${command.replace(/^\\+/, '')}}`;

/**
 * This function returns the shape type of the SVG based on the connected lines.
 * If the SVG is not connected to any line, it returns the default shape type.
 *
 * @param {Object} SVG - SVG object
 * @param {Array} connectedLines - lines touching the SVG
 *
 * @returns {string} The shape type of the SVG.
 */
const parseSVG = (SVG, connectedLines) => {
    const logic = SVG_VARIATION_LOGIC[SVG.shapeType];
    return logic ? logic(SVG, connectedLines) : "";
}

/**
 * @function buildLatexEntry
 * Builds the positioned LaTeX entry for one atom. Every edge attached to it
 * counts, whatever its shape: the atom draws a stub at each of those ports,
 * and the edge's own macro (buildEdgeMacro) bridges the stub ends.
 *
 * @param {Object} SVG - the atom
 * @param {Array} lines - all lines on the canvas
 *
 * @returns {string} the entry, e.g. `(4,-8)*{\afwu {}{}}`
 */
function buildLatexEntry(SVG, lines) {
    const connectedLines = lines.filter(line => doesLineConnectToSVG(line, SVG));
    const svgLatexType = parseSVG(SVG, connectedLines);
    return positioned(SVG.gridCoordinates, buildLatexForShape(svgLatexType, connectedLines, SVG));
}

/**
 * @function frameMacro
 * A frame's macro: \\affr {width}{height}, a rectangle centred on its
 * position, or \\affrb, the same with a shaded background.
 *
 * @param {Object} frame - from toExportModel
 *
 * @returns {string}
 */
const frameMacro = (frame) => `${frame.background ? 'affrb' : 'affr'} ${sizeArg(frame.width)}${sizeArg(frame.height)}`;

/**
 * @function expansionMacro
 * An expansion triangle's macro: \\afexpd {halfWidth}{height}{offset} (apex
 * at top) or \\afexpu (apex at bottom).
 *
 * @param {Object} exp - from toExportModel
 *
 * @returns {string}
 */
const expansionMacro = (exp) =>
    `${exp.direction === 'up' ? 'afexpu' : 'afexpd'} ${sizeArg(exp.halfWidth)}${sizeArg(exp.height)}${sizeArg(exp.offset)}`;

/**
 * @function labelMacro
 * A free label's macro: \\afll{text} puts the text left of its position,
 * \\aflr{text} right of it. The text goes in as typed (math mode).
 *
 * @param {Object} label - from toExportModel
 *
 * @returns {string}
 */
const labelMacro = (label) => `${label.side === 'right' ? 'aflr' : 'afll'}{${label.text}}`;

/**
 * @function latexEntries
 * Returns each exported component with its own LaTeX entry, in export order,
 * so the interface can show exactly which macro every item produces: frames
 * first (a shaded frame is a background, so it must be drawn under what it
 * holds), then expansions, then atoms, then the edges that need a macro of
 * their own, then labels. The entries are the same strings exportToLatex
 * joins. Labels with no text export nothing.
 *
 * @param {Array} SVGs - array of SVG objects
 * @param {Array} lines - array of line objects
 * @param {Object} [marks] - { frames, expansions, labels } from toExportModel
 *
 * @returns {Array} [{ id, kind: 'frame' | 'expansion' | 'atom' | 'edge' | 'label', shapeType, latex }],
 * where an edge's shapeType is `edge-` plus its edgeKind
 */
export const latexEntries = (SVGs, lines, marks = {}) => {
    const frames = (marks.frames || []).map(frame => ({
        id: frame.id, kind: 'frame', shapeType: frame.background ? 'frame-shaded' : 'frame',
        latex: positioned(frame.gridCoordinates, frameMacro(frame)),
    }));
    const expansions = (marks.expansions || []).map(exp => ({
        id: exp.id, kind: 'expansion', shapeType: exp.direction === 'up' ? 'expansion-up' : 'expansion-down',
        latex: positioned(exp.gridCoordinates, expansionMacro(exp)),
    }));
    const atoms = SVGs.map(SVG => ({ id: SVG.id, kind: 'atom', shapeType: SVG.shapeType, latex: buildLatexEntry(SVG, lines) }));
    const crossed = crossings(lines);
    const edges = lines
        .filter(line => edgeKind(line) && !(crossed.get(line.id) || {}).merged)
        .map(line => {
            const crossing = crossed.get(line.id);
            const kind = edgeKind(line);
            if (crossing) return { id: line.id, kind: 'edge', shapeType: 'edge-crossing', latex: positioned(line.gridCoordinates, crossing.macro) };
            if (kind === 'ellipse') return { id: line.id, kind: 'edge', shapeType: 'edge-ellipse', latex: ellipseMacro(line) };
            return { id: line.id, kind: 'edge', shapeType: `edge-${kind}`, latex: positioned(line.gridCoordinates, buildEdgeMacro(line)) };
        });
    const labels = (marks.labels || [])
        .filter(label => label.text.trim())
        .map(label => ({
            id: label.id, kind: 'label', shapeType: `label-${label.side}`,
            latex: positioned(label.gridCoordinates, labelMacro(label)),
        }));
    return [...frames, ...expansions, ...atoms, ...edges, ...labels];
}

/** Supported Virginia Lake outer wrappers around \\af{...}. */
export const EXPORT_WRAPPERS = ['none', 'trim', 'trimabove', 'trimbelow', 'raise', 'lower'];

/**
 * Inspects exported entries to report any extra LaTeX package options needed
 * to compile (such as \\xyoption{arc} for dotted ellipses).
 *
 * @param {Array} entries - from latexEntries
 * @returns {{ needsArc: boolean }}
 */
export const exportRequirements = (entries = []) => ({
    needsArc: entries.some(entry => entry.shapeType === 'edge-ellipse'),
});

/**
 * exportToLatex is the main function that is called to export the diagram to
 * LaTeX: every item's entry (see latexEntries), joined inside \\af{...},
 * optionally wrapped (\\aftrim, \\aflower, etc.) and locally scaled via
 * \\afunit and \\afsetparams.
 *
 * @param {Array} SVGs - array of SVG objects
 * @param {Array} lines - array of line objects
 * @param {Object} [marks] - { frames, expansions, labels } from toExportModel
 * @param {Object} [options] - { wrapper?: string, scale?: number }
 *
 * @returns {string} The LaTeX for the whole sheet.
 */
export const exportToLatex = (SVGs, lines, marks, options = {}) => {
    const entries = latexEntries(SVGs, lines, marks).map(entry => entry.latex);
    let body = `\\af{\n${entries.join(';\n')}}`;
    const wrapper = options.wrapper;
    if (wrapper && wrapper !== 'none' && EXPORT_WRAPPERS.includes(wrapper)) {
        body = `\\af${wrapper}{${body}}`;
    }
    const scale = Number(options.scale);
    if (Number.isFinite(scale) && scale > 0 && Math.abs(scale - 1) > 1e-6) {
        const unit = Math.round(0.01 * scale * 100000) / 100000;
        body = `{\\afunit=${unit}pt\\afsetparams\n${body}}`;
    }
    return body;
}
