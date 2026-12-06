/**
 * @fileoverview Adapter from the graph model to the input latexExportLogic
 * reads (`SVGs` and `lines`), in Virginia Lake's \af coordinates.
 */

import { GRID, MARKER_STEP, bezierBulge, bezierPoint, classifyCurvature, edgeBezier, isMarker, isNoStub, snapStep } from "./geometry";
import { SVG_VARIATION_LOGIC } from "../shapeLogic";

/**
 * @constant EXPORT_UNITS
 * \af coordinate units per grid square, across and up. The manual's figures
 * space atoms 4 units apart across and 8 up: each atom's stubs reach 4 units
 * above or below its centre, so two atoms one square apart have stubs that
 * just meet.
 */
export const EXPORT_UNITS = { x: 4, y: 8 };

const UPWARD = { top: [0, 4], bottomLeft: [-2, -4], bottomMiddle: [0, -4], bottomRight: [2, -4] };
const DOWNWARD = { bottom: [0, -4], topLeft: [-2, 4], topMiddle: [0, 4], topRight: [2, 4] };

/**
 * @constant STUB_ENDS
 * Where each port's stub ends in the atom's macro, in \af units from the
 * atom's centre, y up (from virginialake.sty: stems run 4 units from the
 * centre, and side legs sit 2 units to either side). Edges that export as
 * their own macros (jumps and curls) run between these points.
 */
export const STUB_ENDS = {
    upwardTriangle: UPWARD,
    upwardTriangleFilled: UPWARD,
    downwardTriangle: DOWNWARD,
    downwardTriangleFilled: DOWNWARD,
    upwardCurvedLine: { left: [-2, 4], right: [2, 4] },     // \afiu: legs up
    downwardCurvedLine: { left: [-2, -4], right: [2, -4] }, // \afid: legs down
    circleFilled: {
        top: [0, 4], topLeft: [-2, 4], topRight: [2, 4],
        bottom: [0, -4], bottomLeft: [-2, -4], bottomRight: [2, -4],
    },
    openEnd: { top: [0, 0], bottom: [0, 0] }, // no stubs: edges reach the point itself
    barDown: { top: [0, 0] },
    barUp: { bottom: [0, 0] },
    verticalEllipsis: { top: [0, 0], bottom: [0, 0] },
};

/**
 * @constant LEGGED_VARIANTS
 * The macro variants with two side legs that the package can widen, by the
 * variant name shapeLogic gives them: their left and right leg ports, and
 * whether they also have a long form (X). Couplings have both the widened (x)
 * and long (X) forms; interactions have only x.
 */
export const LEGGED_VARIANTS = {
    upwardTriangleWithThreeLines: { legs: ['bottomLeft', 'bottomRight'], long: true },
    upwardTriangleWithBottomTwoLines: { legs: ['bottomLeft', 'bottomRight'], long: true },
    upwardTriangleFilledWithThreeLines: { legs: ['bottomLeft', 'bottomRight'], long: true },
    upwardTriangleFilledWithBottomTwoLines: { legs: ['bottomLeft', 'bottomRight'], long: true },
    downwardTriangleWithThreeLines: { legs: ['topLeft', 'topRight'], long: true },
    downwardTriangleWithTwoTopLines: { legs: ['topLeft', 'topRight'], long: true },
    downwardTriangleFilledWithThreeLines: { legs: ['topLeft', 'topRight'], long: true },
    downwardTriangleFilledWithTwoTopLines: { legs: ['topLeft', 'topRight'], long: true },
    circleWithTopTwoLinesAndBottomLine: { legs: ['topLeft', 'topRight'], long: true },
    circleWithTopTwoLines: { legs: ['topLeft', 'topRight'], long: true },
    circleWithBottomTwoLinesAndTopLine: { legs: ['bottomLeft', 'bottomRight'], long: true },
    circleWithBottomTwoLines: { legs: ['bottomLeft', 'bottomRight'], long: true },
    upwardCurvedLineWithBothLines: { legs: ['left', 'right'], long: false },
    downwardCurvedLineWithBothLines: { legs: ['left', 'right'], long: false },
};

/**
 * How far a long (X) coupling's legs reach up or down from its triangle, in
 * \af units: 8.135 in virginialake.sty, taken as 8 so the edges that meet them
 * keep whole sizes (the 0.135 overlaps the next stub on the same line).
 */
const LONG_LEG_REACH = 8;

/**
 * How far a long (X) coupling's triangle sits from the point it is placed at,
 * away from its legs. The package draws it as one box (stem 4 above the
 * triangle, legs 8.135 below) and xy-pic centres a box on its point, so the
 * triangle is 12.135 / 2 - 4 off centre. The export moves the point by this
 * much so the triangle lands on the atom (measured on a compiled sheet).
 */
export const LONG_CENTRE_OFFSET = 2.0675;

const round2 = (n) => Math.round(n * 100) / 100 + 0;

const gcd = (a, b) => (b ? gcd(b, a % b) : a);

/**
 * A positive ratio as a fraction {m, n} in lowest terms, with n at most 8.
 */
const toFraction = (ratio) => {
    let best = { m: Math.max(1, Math.round(ratio)), n: 1 };
    for (let n = 1; n <= 8; n++) {
        const m = Math.round(ratio * n);
        if (m > 0 && Math.abs(m / n - ratio) < Math.abs(best.m / best.n - ratio) - 1e-9) best = { m, n };
    }
    const d = gcd(best.m, best.n);
    return { m: best.m / d, n: best.n / d };
};

/** A world point in \af units (y up), unrounded: frames and labels sit between grid points. */
const worldUnits = (point) => ({
    x: round2(point.x / GRID * EXPORT_UNITS.x),
    y: round2(-point.y / GRID * EXPORT_UNITS.y),
});

/**
 * An atom's position in \af units (y up), rounded to at least half a grid
 * square (2 across, 4 up) or a quarter square for `\afvdj` (`snapStep`), so
 * atoms nudged onto half-squares keep exact integer coordinates on export.
 */
const atomUnits = (atom) => {
    const step = Math.min(snapStep(atom.type), MARKER_STEP);
    const scale = step / GRID;
    return {
        x: Math.round(atom.x / step) * scale * EXPORT_UNITS.x + 0,
        y: Math.round(-atom.y / step) * scale * EXPORT_UNITS.y + 0,
    };
};

const round4 = (n) => Math.round(n * 10000) / 10000 + 0;

/**
 * Which end of an edge prints its labels: the lower atom stub, unless that
 * end has no stub macro (openEnd/barDown/barUp) or an explicit vertical
 * segment label position (`top` / `bottom`) was chosen. Returns `null` when
 * the segment macro (\afvd / \afvu) should print the labels instead.
 */
const labelledEndOf = (graph, edge, ends, isSegment) => {
    if (isSegment && (edge.labelPosition === "top" || edge.labelPosition === "bottom")) return null;
    const canCarry = [edge.from, edge.to].map(end => !isNoStub(graph.atoms[end.atom].type));
    if (!canCarry[0] && !canCarry[1]) return null;
    if (canCarry[0] !== canCarry[1]) return canCarry[0] ? 0 : 1;
    return lowerEnd(ends, [atomUnits(graph.atoms[edge.from.atom]), atomUnits(graph.atoms[edge.to.atom])]);
};

/**
 * Where an edge end's stub ends, in \af units. A widened atom's legs end
 * `halfWidth` to either side instead, and a long one's reach LONG_LEG_REACH.
 */
const stubEnd = (graph, end, widths = {}) => {
    const atom = graph.atoms[end.atom];
    const base = atomUnits(atom);
    let [dx, dy] = (STUB_ENDS[atom.type] && STUB_ENDS[atom.type][end.port]) || [0, 0];
    const widen = widths[end.atom];
    if (widen && widen.legs.includes(end.port)) {
        dx = Math.sign(dx) * widen.halfWidth;
        if (widen.long) dy = Math.sign(dy) * LONG_LEG_REACH;
    }
    return { x: base.x + dx, y: base.y + dy };
};

/**
 * Which end of an edge (0 = from, 1 = to) is lower: the lower stub end, or
 * where the stubs are level (they meet, for atoms one square apart) the lower
 * atom, or else the end it was drawn from.
 */
const lowerEnd = (ends, centres) => {
    const below = (a, b) => (a.y < b.y - 1e-9 ? 0 : b.y < a.y - 1e-9 ? 1 : null);
    const byStub = below(ends[0], ends[1]);
    if (byStub !== null) return byStub;
    const byAtom = below(centres[0], centres[1]);
    return byAtom !== null ? byAtom : 0;
};

/** The edge attached to an atom at a port, and the end on its far side. */
const edgeAtPort = (graph, atomId, port) => {
    for (const id of graph.order.edges) {
        const edge = graph.edges[id];
        if (edge.from.atom === atomId && edge.from.port === port) return edge.to;
        if (edge.to.atom === atomId && edge.to.port === port) return edge.from;
    }
    return null;
};

/**
 * @function legWidths
 * Widens each two-legged coupling or interaction so its legs reach the stubs
 * they connect to (the package's x and X variants). The legs stay symmetric
 * about the atom: their half-width is half the distance between the two far
 * stub ends, as the ratio m/n to the standard half-width of 2. A coupling
 * whose far stubs are both at least LONG_LEG_REACH away up or down takes the
 * long form. Far stubs are measured unwidened, so two widened atoms joined
 * leg to leg don't depend on each other; jumps bridge whatever remains.
 *
 * @param {Object} graph
 * @param {Array} lines - edges with startNode/endNode, for shapeLogic
 *
 * @returns {Object} atom id → { legs, halfWidth, long, m, n }, only for atoms
 * that differ from the standard macro
 */
const legWidths = (graph, lines) => {
    const widths = {};
    graph.order.atoms.forEach(id => {
        const atom = graph.atoms[id];
        const logic = SVG_VARIATION_LOGIC[atom.type];
        const connected = lines.filter(line => line.startNode.svgId === id || line.endNode.svgId === id);
        const variant = logic ? logic({ id, shapeType: atom.type }, connected) : null;
        const spec = LEGGED_VARIANTS[variant];
        if (!spec) return;

        const centre = atomUnits(atom);
        const [left, right] = spec.legs.map(port => stubEnd(graph, edgeAtPort(graph, id, port)));
        const symmetric = Math.abs((left.x + right.x) / 2 - centre.x) < 1e-6;
        const halfWidth = (right.x - left.x) / 2;
        const legDirection = Math.sign(STUB_ENDS[atom.type][spec.legs[0]][1]);
        const long = spec.long && symmetric && [left, right].every(end => (end.y - centre.y) * legDirection >= LONG_LEG_REACH - 1e-9);
        const standardHalfWidth = Math.abs(STUB_ENDS[atom.type][spec.legs[0]][0]);
        const wider = symmetric && halfWidth > 0 && Math.abs(halfWidth - standardHalfWidth) > 1e-9;
        if (!wider && !long) return;

        const { m, n } = wider ? toFraction(halfWidth / standardHalfWidth) : { m: 1, n: 1 };
        widths[id] = { legs: spec.legs, halfWidth: standardHalfWidth * m / n, long, m, n, legDirection };
    });
    return widths;
};

/**
 * Builds the export pipeline's view of the sheet. All coordinates are \af
 * units (EXPORT_UNITS per grid square, y up).
 *
 * - each atom (but not markers) → { id, shapeType, gridCoordinates, widen? }, where widen is
 *   { m, n, long } for a coupling or interaction whose legs are widened by
 *   m/n (and lengthened, if long); see legWidths. A long one is placed
 *   LONG_CENTRE_OFFSET towards its legs, so its triangle sits on the atom
 * - each edge → { id, startNode, endNode, labelledEnd, color, leftText,
 *   rightText, type, labelPosition, curvature, ends, bulge, mid, gridCoordinates }
 * - each frame → { id, gridCoordinates, width, height, background }
 * - each expansion → { id, gridCoordinates, halfWidth, height, offset, direction }
 * - each label → { id, gridCoordinates, text, side }
 *
 * @param {Object} graph
 * @param {Object} [options]
 * @param {boolean} [options.normalizeOrigin=false] - shift all exported coordinates so the bottom-leftmost item sits at (0,0)
 *
 * @returns {{SVGs: Array, lines: Array, frames: Array, expansions: Array, labels: Array}}
 */
export const toExportModel = (graph, options = {}) => {
    const drawn = graph.order.edges
        .map(id => ({ id, edge: graph.edges[id] }))
        .map(({ id, edge }) => ({ id, edge, b: edgeBezier(graph, edge) }))
        .filter(({ b }) => b);
    const widths = legWidths(graph, drawn.map(({ edge }) => ({
        startNode: { svgId: edge.from.atom, type: edge.from.port },
        endNode: { svgId: edge.to.atom, type: edge.to.port },
    })));

    // Markers (open ends) draw nothing in the export; edges still reach them.
    const SVGs = graph.order.atoms.filter(id => !isMarker(graph.atoms[id].type)).map(id => {
        const atom = graph.atoms[id];
        const SVG = { id, shapeType: atom.type, gridCoordinates: atomUnits(atom) };
        const widen = widths[id];
        if (widen) {
            SVG.widen = { m: widen.m, n: widen.n, long: widen.long };
            if (widen.long) {
                const y = SVG.gridCoordinates.y + widen.legDirection * LONG_CENTRE_OFFSET;
                SVG.gridCoordinates = { x: SVG.gridCoordinates.x, y: round4(y) };
            }
        }
        return SVG;
    });

    const lines = [];
    drawn.forEach(({ id, edge, b }) => {
        const ends = [stubEnd(graph, edge.from, widths), stubEnd(graph, edge.to, widths)];
        const startNode = { svgId: edge.from.atom, type: edge.from.port };
        const endNode = { svgId: edge.to.atom, type: edge.to.port };
        const curvature = classifyCurvature(edge, b);
        const isSegment = edge.style !== "dotted"
            && curvature === "straight"
            && Math.abs(ends[0].x - ends[1].x) <= 0.01
            && Math.abs(ends[0].y - ends[1].y) > 0.01;
        const labelledIdx = labelledEndOf(graph, edge, ends, isSegment);
        lines.push({
            id,
            startNode,
            endNode,
            labelledEnd: labelledIdx === null ? null : (labelledIdx === 1 ? endNode : startNode),
            color: edge.color,
            leftText: edge.leftText,
            rightText: edge.rightText,
            type: edge.style,
            labelPosition: edge.labelPosition || "auto",
            curvature,
            ends,
            bulge: round2(bezierBulge(b) / GRID * EXPORT_UNITS.x),
            mid: worldUnits(bezierPoint(b, 0.5)),
            gridCoordinates: { x: round2((ends[0].x + ends[1].x) / 2), y: round2((ends[0].y + ends[1].y) / 2) },
        });
    });

    const frames = (graph.order.frames || []).map(id => {
        const f = graph.frames[id];
        return {
            id,
            gridCoordinates: worldUnits({ x: (f.x1 + f.x2) / 2, y: (f.y1 + f.y2) / 2 }),
            width: round2((f.x2 - f.x1) / GRID * EXPORT_UNITS.x),
            height: round2((f.y2 - f.y1) / GRID * EXPORT_UNITS.y),
            background: f.background,
        };
    });

    const expansions = (graph.order.expansions || []).map(id => {
        const ex = graph.expansions[id];
        const midX = (ex.x1 + ex.x2) / 2;
        const midY = (ex.y1 + ex.y2) / 2;
        return {
            id,
            gridCoordinates: worldUnits({ x: midX, y: midY }),
            halfWidth: round2((ex.x2 - ex.x1) / 2 / GRID * EXPORT_UNITS.x),
            height: round2((ex.y2 - ex.y1) / GRID * EXPORT_UNITS.y),
            offset: round2((ex.apexX - midX) / GRID * EXPORT_UNITS.x),
            direction: ex.direction === "up" ? "up" : "down",
        };
    });

    const labels = (graph.order.labels || []).map(id => {
        const label = graph.labels[id];
        return { id, gridCoordinates: worldUnits(label), text: label.text, side: label.side };
    });

    if (options.normalizeOrigin) {
        const anchors = [];
        graph.order.atoms.forEach(id => anchors.push(atomUnits(graph.atoms[id])));
        (graph.order.frames || []).forEach(id => {
            const f = graph.frames[id];
            anchors.push(worldUnits({ x: f.x1, y: f.y2 }));
        });
        (graph.order.expansions || []).forEach(id => {
            const ex = graph.expansions[id];
            anchors.push(worldUnits({ x: ex.x1, y: ex.y2 }));
        });
        labels.forEach(l => { if (l.text.trim()) anchors.push(l.gridCoordinates); });

        if (anchors.length > 0) {
            const minX = Math.min(...anchors.map(p => p.x));
            const minY = Math.min(...anchors.map(p => p.y));
            const shift = (p, fn = round2) => ({ x: fn(p.x - minX), y: fn(p.y - minY) });

            SVGs.forEach(svg => {
                svg.gridCoordinates = shift(svg.gridCoordinates, svg.widen && svg.widen.long ? round4 : round2);
            });
            lines.forEach(line => {
                line.ends = line.ends.map(p => shift(p));
                line.mid = shift(line.mid);
                line.gridCoordinates = shift(line.gridCoordinates);
            });
            frames.forEach(frame => { frame.gridCoordinates = shift(frame.gridCoordinates); });
            expansions.forEach(exp => { exp.gridCoordinates = shift(exp.gridCoordinates); });
            labels.forEach(label => { label.gridCoordinates = shift(label.gridCoordinates); });
        }
    }

    return { SVGs, lines, frames, expansions, labels };
};
