/**
 * @fileoverview Pure geometry for the sheet: atom drawings and ports, edge
 * curves, hit testing, snapping and curvature classification. Nothing here
 * touches the DOM or React, so every function is unit-testable.
 *
 * Coordinates: "world" units are sheet pixels at 100% zoom, with the origin
 * (0,0) on the grid origin and y pointing down (SVG convention). Exported grid
 * coordinates flip y so that up is positive.
 */

/** Grid spacing in world units. The export scales grid squares to \af units (EXPORT_UNITS). */
export const GRID = 100;

/** Side of an atom's local drawing box. */
export const LOCAL_SIZE = 50;

/** Rendered side of a placed atom in world units. */
export const ATOM_SIZE = 112;

/** Scale from an atom's local box to world units. */
export const ATOM_SCALE = ATOM_SIZE / LOCAL_SIZE;

const UPWARD_POINTS = [[25, 5], [45, 40], [5, 40]];
const DOWNWARD_POINTS = [[25, 45], [45, 10], [5, 10]];
const CIRCLE_R = 9;
const DIAG = CIRCLE_R * Math.SQRT1_2;

const upwardPorts = {
    top: { x: 25, y: 5 },
    bottomLeft: { x: 5, y: 40 },
    bottomMiddle: { x: 25, y: 40 },
    bottomRight: { x: 45, y: 40 },
};

const downwardPorts = {
    bottom: { x: 25, y: 45 },
    topLeft: { x: 5, y: 10 },
    topMiddle: { x: 25, y: 10 },
    topRight: { x: 45, y: 10 },
};

/**
 * @constant ATOM_GEOMETRY
 * The single source of truth for each atom type: what it draws and where its
 * named ports sit, in its 50×50 local box (centre at 25,25). Port names are
 * the NODE_TYPES the shapeLogic files read.
 *
 * shape.kind is 'polygon' (points), 'path' (d) or 'circle' (cx, cy, r).
 */
export const ATOM_GEOMETRY = {
    upwardTriangle: {
        shape: { kind: "polygon", points: UPWARD_POINTS, filled: false },
        ports: upwardPorts,
    },
    upwardTriangleFilled: {
        shape: { kind: "polygon", points: UPWARD_POINTS, filled: true },
        ports: upwardPorts,
    },
    downwardTriangle: {
        shape: { kind: "polygon", points: DOWNWARD_POINTS, filled: false },
        ports: downwardPorts,
    },
    downwardTriangleFilled: {
        shape: { kind: "polygon", points: DOWNWARD_POINTS, filled: true },
        ports: downwardPorts,
    },
    // Interactions follow their macros: \afiu is a cup whose legs go up,
    // \afid a cap whose legs go down.
    upwardCurvedLine: {
        shape: { kind: "path", d: "M10 20 Q25 30 40 20", filled: false },
        ports: { left: { x: 10, y: 20 }, right: { x: 40, y: 20 } },
    },
    downwardCurvedLine: {
        shape: { kind: "path", d: "M10 30 Q25 20 40 30", filled: false },
        ports: { left: { x: 10, y: 30 }, right: { x: 40, y: 30 } },
    },
    circleFilled: {
        shape: { kind: "circle", cx: 25, cy: 25, r: CIRCLE_R, filled: true },
        ports: {
            top: { x: 25, y: 25 - CIRCLE_R },
            topLeft: { x: 25 - DIAG, y: 25 - DIAG },
            topRight: { x: 25 + DIAG, y: 25 - DIAG },
            bottom: { x: 25, y: 25 + CIRCLE_R },
            bottomLeft: { x: 25 - DIAG, y: 25 + DIAG },
            bottomRight: { x: 25 + DIAG, y: 25 + DIAG },
        },
    },
};

/** @returns {boolean} whether `type` is a known atom type */
export const isAtomType = (type) => Object.prototype.hasOwnProperty.call(ATOM_GEOMETRY, type);

/* ---------- Vectors ---------- */

const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y });
const scale = (a, k) => ({ x: a.x * k, y: a.y * k });
const dot = (a, b) => a.x * b.x + a.y * b.y;
const len = (a) => Math.hypot(a.x, a.y);

/** @returns {number} distance between two points */
export const distance = (a, b) => len(sub(a, b));

/* ---------- Ports ---------- */

/**
 * World position of an atom's port.
 *
 * @param {Object} atom - { type, x, y } with (x, y) the atom's centre
 * @param {string} port - port name, e.g. 'top'
 *
 * @returns {{x:number,y:number}|null} the port centre, or null if unknown
 */
export const portWorld = (atom, port) => {
    const geometry = atom && ATOM_GEOMETRY[atom.type];
    const local = geometry && geometry.ports[port];
    if (!local) return null;
    return {
        x: atom.x + (local.x - LOCAL_SIZE / 2) * ATOM_SCALE,
        y: atom.y + (local.y - LOCAL_SIZE / 2) * ATOM_SCALE,
    };
};

/**
 * The set of ports already holding an edge, as "atomId:port" keys.
 *
 * @param {Object} graph
 * @param {string} [ignoreEdgeId] - an edge whose ports should count as free
 *
 * @returns {Set<string>}
 */
export const occupiedPorts = (graph, ignoreEdgeId) => {
    const used = new Set();
    Object.values(graph.edges).forEach(edge => {
        if (edge.id === ignoreEdgeId) return;
        used.add(`${edge.from.atom}:${edge.from.port}`);
        used.add(`${edge.to.atom}:${edge.to.port}`);
    });
    return used;
};

/**
 * The port nearest to a point, within a radius.
 *
 * @param {Object} graph
 * @param {{x:number,y:number}} point - world point
 * @param {number} radius - world units
 * @param {Object} [options]
 * @param {string} [options.excludeAtom] - skip this atom's ports
 * @param {Set<string>} [options.occupied] - skip these "atomId:port" keys
 *
 * @returns {{atom:string, port:string, x:number, y:number, dist:number}|null}
 */
export const nearestPort = (graph, point, radius, { excludeAtom, occupied } = {}) => {
    let best = null;
    Object.values(graph.atoms).forEach(atom => {
        if (atom.id === excludeAtom) return;
        Object.keys(ATOM_GEOMETRY[atom.type].ports).forEach(port => {
            if (occupied && occupied.has(`${atom.id}:${port}`)) return;
            const p = portWorld(atom, port);
            const dist = distance(p, point);
            if (dist <= radius && (!best || dist < best.dist)) {
                best = { atom: atom.id, port, x: p.x, y: p.y, dist };
            }
        });
    });
    return best;
};

/* ---------- Edges ---------- */

/**
 * The chord frame of a segment: unit vector along it, unit normal, length.
 * The normal is the chord rotated +90° in SVG space, so its sign matches the
 * signed-area convention the old curvature helpers used.
 */
const chordFrame = (p0, p3) => {
    const d = sub(p3, p0);
    const length = len(d);
    if (length < 1e-6) return { u: { x: 1, y: 0 }, v: { x: 0, y: 1 }, length: 1e-6 };
    const u = scale(d, 1 / length);
    return { u, v: { x: -u.y, y: u.x }, length };
};

/**
 * Converts a handle stored in the chord frame ({t, n}, both as fractions of
 * the chord length) to a world point.
 */
export const handleToWorld = (handle, p0, p3) => {
    const { u, v, length } = chordFrame(p0, p3);
    return add(p0, add(scale(u, handle.t * length), scale(v, handle.n * length)));
};

/**
 * Converts a world point to a handle in the chord frame of p0→p3.
 */
export const worldToHandle = (point, p0, p3) => {
    const { u, v, length } = chordFrame(p0, p3);
    const r = sub(point, p0);
    return { t: dot(r, u) / length, n: dot(r, v) / length };
};

/** Default handles: a straight edge. */
export const STRAIGHT_HANDLES = { h1: { t: 1 / 3, n: 0 }, h2: { t: 2 / 3, n: 0 } };

/**
 * World endpoints of an edge, derived from its atoms.
 *
 * @returns {{p0:{x,y}, p3:{x,y}}|null} null if an atom or port is missing
 */
export const edgeEndpoints = (graph, edge) => {
    const p0 = portWorld(graph.atoms[edge.from.atom], edge.from.port);
    const p3 = portWorld(graph.atoms[edge.to.atom], edge.to.port);
    return p0 && p3 ? { p0, p3 } : null;
};

/**
 * The cubic Bézier of an edge in world space.
 *
 * @returns {{p0, p1, p2, p3}|null}
 */
export const edgeBezier = (graph, edge) => {
    const ends = edgeEndpoints(graph, edge);
    if (!ends) return null;
    const { p0, p3 } = ends;
    return { p0, p1: handleToWorld(edge.h1, p0, p3), p2: handleToWorld(edge.h2, p0, p3), p3 };
};

/** Point on a cubic Bézier at parameter t. */
export const bezierPoint = ({ p0, p1, p2, p3 }, t) => {
    const s = 1 - t;
    const a = s * s * s, b = 3 * s * s * t, c = 3 * s * t * t, d = t * t * t;
    return {
        x: a * p0.x + b * p1.x + c * p2.x + d * p3.x,
        y: a * p0.y + b * p1.y + c * p2.y + d * p3.y,
    };
};

/** Tangent (derivative) of a cubic Bézier at parameter t. */
export const bezierTangent = ({ p0, p1, p2, p3 }, t) => {
    const s = 1 - t;
    const a = 3 * s * s, b = 6 * s * t, c = 3 * t * t;
    return {
        x: a * (p1.x - p0.x) + b * (p2.x - p1.x) + c * (p3.x - p2.x),
        y: a * (p1.y - p0.y) + b * (p2.y - p1.y) + c * (p3.y - p2.y),
    };
};

/** Unit normal of a cubic Bézier at t, falling back to the chord normal. */
export const bezierNormal = (b, t) => {
    let tangent = bezierTangent(b, t);
    if (len(tangent) < 1e-6) tangent = sub(b.p3, b.p0);
    const l = len(tangent) || 1;
    return { x: -tangent.y / l, y: tangent.x / l };
};

const fmt = (n) => (Math.round(n * 100) / 100).toString();

/** SVG path data for a cubic Bézier. */
export const bezierPath = ({ p0, p1, p2, p3 }) =>
    `M${fmt(p0.x)},${fmt(p0.y)}C${fmt(p1.x)},${fmt(p1.y)},${fmt(p2.x)},${fmt(p2.y)},${fmt(p3.x)},${fmt(p3.y)}`;

/**
 * SVG path data for a curve offset sideways by `offset` world units, sampled
 * along the curve's normals so the two strokes of a double edge stay parallel
 * however the edge bends.
 */
export const offsetPath = (b, offset, samples = 32) => {
    const points = [];
    for (let i = 0; i <= samples; i++) {
        const t = i / samples;
        points.push(add(bezierPoint(b, t), scale(bezierNormal(b, t), offset)));
    }
    return points.map((p, i) => `${i ? "L" : "M"}${fmt(p.x)},${fmt(p.y)}`).join("");
};

/* ---------- Curvature ---------- */

/**
 * The leftmost and rightmost x a curve reaches, sampled along it.
 *
 * @returns {{minX:number, maxX:number}}
 */
export const bezierXExtent = (b, samples = 48) => {
    let minX = Infinity;
    let maxX = -Infinity;
    for (let i = 0; i <= samples; i++) {
        const { x } = bezierPoint(b, i / samples);
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
    }
    return { minX, maxX };
};

/**
 * How far a curve bows sideways past both of its endpoints, in world units
 * (0 if it stays between them).
 */
export const bezierBulge = (b) => {
    const { minX, maxX } = bezierXExtent(b);
    return Math.max(0, Math.min(b.p0.x, b.p3.x) - minX, maxX - Math.max(b.p0.x, b.p3.x));
};

/** A handle further than this (fraction of the chord) from it bends the edge. */
export const STRAIGHT_TOLERANCE = 0.05;

/**
 * Classifies an edge's shape for the export. Deterministic, and the same
 * whichever end the edge was drawn from.
 *
 * - straight: both handles lie (nearly) on the chord
 * - s-curve / inverted-s-curve: the handles bend to opposite sides; s-curve
 *   when the handle nearer the start is on the positive (signed-area) side
 * - left-bulge / right-bulge: bends to one side and the curve reaches past
 *   both endpoints horizontally
 * - curved: any other bend
 *
 * @param {Object} edge - with h1 and h2 in the chord frame
 * @param {Object} b - the edge's Bézier, from edgeBezier
 *
 * @returns {'straight'|'curved'|'left-bulge'|'right-bulge'|'s-curve'|'inverted-s-curve'}
 */
export const classifyCurvature = (edge, b) => {
    const { h1, h2 } = edge;
    if (Math.abs(h1.n) < STRAIGHT_TOLERANCE && Math.abs(h2.n) < STRAIGHT_TOLERANCE) return "straight";

    if (Math.sign(h1.n) !== Math.sign(h2.n) &&
        Math.abs(h1.n) >= STRAIGHT_TOLERANCE && Math.abs(h2.n) >= STRAIGHT_TOLERANCE) {
        const [nearStart, nearEnd] = h1.t <= h2.t ? [h1, h2] : [h2, h1];
        if (nearStart.n > 0 && nearEnd.n < 0) return "s-curve";
        return "inverted-s-curve";
    }

    const length = distance(b.p0, b.p3);
    const tolerance = Math.max(2, length * 0.02);
    const { minX, maxX } = bezierXExtent(b);
    if (minX < Math.min(b.p0.x, b.p3.x) - tolerance) return "left-bulge";
    if (maxX > Math.max(b.p0.x, b.p3.x) + tolerance) return "right-bulge";
    return "curved";
};

/* ---------- Grid ---------- */

/** Rounds a world point to the nearest grid point. */
export const snap = (point) => ({
    x: Math.round(point.x / GRID) * GRID,
    y: Math.round(point.y / GRID) * GRID,
});

/**
 * @constant MARK_STEP
 * Snap step for frames and labels: a quarter square, which is 1 export unit
 * across and 2 up.
 */
export const MARK_STEP = GRID / 4;

/** Rounds a world point to the nearest quarter square (frames and labels). */
export const snapMark = (point) => ({
    x: Math.round(point.x / MARK_STEP) * MARK_STEP + 0,
    y: Math.round(point.y / MARK_STEP) * MARK_STEP + 0,
});

/** Exported grid coordinates of a world point (y up). */
export const toGrid = (point) => ({
    x: Math.round(point.x / GRID) + 0,
    y: Math.round(-point.y / GRID) + 0,
});

/**
 * The grid point nearest to `point` that no atom sits on, searching outward
 * ring by ring. Used to place new atoms without stacking them.
 */
export const freeGridPoint = (graph, point) => {
    const start = snap(point);
    const taken = new Set(Object.values(graph.atoms).map(atom => {
        const s = snap(atom);
        return `${s.x},${s.y}`;
    }));
    for (let ring = 0; ring < 50; ring++) {
        const candidates = [];
        for (let dx = -ring; dx <= ring; dx++) {
            for (let dy = -ring; dy <= ring; dy++) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
                candidates.push({ x: start.x + dx * GRID, y: start.y + dy * GRID });
            }
        }
        candidates.sort((a, b) => distance(a, point) - distance(b, point));
        const free = candidates.find(c => !taken.has(`${c.x},${c.y}`));
        if (free) return free;
    }
    return start;
};
