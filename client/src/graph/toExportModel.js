/**
 * @fileoverview Adapter from the graph model to the input latexExportLogic
 * reads (`SVGs` and `lines`), in Virginia Lake's \af coordinates.
 */

import { GRID, bezierBulge, classifyCurvature, edgeBezier, toGrid } from "./geometry";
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

/** An atom's position in \af units (y up). */
const atomUnits = (atom) => {
    const grid = toGrid(atom);
    return { x: grid.x * EXPORT_UNITS.x, y: grid.y * EXPORT_UNITS.y };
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
        const halfWidth = (right.x - left.x) / 2;
        const legDirection = Math.sign(STUB_ENDS[atom.type][spec.legs[0]][1]);
        const long = spec.long && [left, right].every(end => (end.y - centre.y) * legDirection >= LONG_LEG_REACH - 1e-9);
        const standardHalfWidth = Math.abs(STUB_ENDS[atom.type][spec.legs[0]][0]);
        const wider = halfWidth > 0 && Math.abs(halfWidth - standardHalfWidth) > 1e-9;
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
 * - each atom → { id, shapeType, gridCoordinates, widen? }, where widen is
 *   { m, n, long } for a coupling or interaction whose legs are widened by
 *   m/n (and lengthened, if long); see legWidths. A long one is placed
 *   LONG_CENTRE_OFFSET towards its legs, so its triangle sits on the atom
 * - each edge → { id, startNode, endNode, labelledEnd, color, leftText,
 *   rightText, type, curvature, ends, bulge, gridCoordinates } where
 *   startNode/endNode are { svgId, type }, `ends` are the two stub ends the
 *   edge joins, `bulge` is how far it bows sideways past them, and
 *   gridCoordinates is their midpoint. Both atoms draw a stub of the edge,
 *   but only `labelledEnd` (the lower one; see lowerEnd) prints its labels,
 *   so each label appears once, as in the manual's figures
 *
 * @param {Object} graph
 *
 * - each frame → { id, gridCoordinates, width, height, background }, its
 *   centre and size in \af units
 * - each label → { id, gridCoordinates, text, side }
 *
 * @returns {{SVGs: Array, lines: Array, frames: Array, labels: Array}}
 */
export const toExportModel = (graph) => {
    const drawn = graph.order.edges
        .map(id => ({ id, edge: graph.edges[id] }))
        .map(({ id, edge }) => ({ id, edge, b: edgeBezier(graph, edge) }))
        .filter(({ b }) => b);
    const widths = legWidths(graph, drawn.map(({ edge }) => ({
        startNode: { svgId: edge.from.atom, type: edge.from.port },
        endNode: { svgId: edge.to.atom, type: edge.to.port },
    })));

    const SVGs = graph.order.atoms.map(id => {
        const atom = graph.atoms[id];
        const SVG = { id, shapeType: atom.type, gridCoordinates: atomUnits(atom) };
        const widen = widths[id];
        if (widen) {
            SVG.widen = { m: widen.m, n: widen.n, long: widen.long };
            if (widen.long) {
                const y = SVG.gridCoordinates.y + widen.legDirection * LONG_CENTRE_OFFSET;
                SVG.gridCoordinates = { x: SVG.gridCoordinates.x, y: Math.round(y * 10000) / 10000 + 0 };
            }
        }
        return SVG;
    });

    const lines = [];
    drawn.forEach(({ id, edge, b }) => {
        const ends = [stubEnd(graph, edge.from, widths), stubEnd(graph, edge.to, widths)];
        const startNode = { svgId: edge.from.atom, type: edge.from.port };
        const endNode = { svgId: edge.to.atom, type: edge.to.port };
        lines.push({
            id,
            startNode,
            endNode,
            labelledEnd: lowerEnd(ends, [atomUnits(graph.atoms[edge.from.atom]), atomUnits(graph.atoms[edge.to.atom])]) === 1 ? endNode : startNode,
            color: edge.color,
            leftText: edge.leftText,
            rightText: edge.rightText,
            type: edge.style,
            curvature: classifyCurvature(edge, b),
            ends,
            bulge: round2(bezierBulge(b) / GRID * EXPORT_UNITS.x),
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

    const labels = (graph.order.labels || []).map(id => {
        const label = graph.labels[id];
        return { id, gridCoordinates: worldUnits(label), text: label.text, side: label.side };
    });

    return { SVGs, lines, frames, labels };
};
