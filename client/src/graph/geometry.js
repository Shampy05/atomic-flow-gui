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

/** Port directions, as the sign of world y: a leg that leaves upwards or downwards. */
export const UP = -1;
export const DOWN = 1;

/** Default radius of a port's disc in the local box. */
export const PORT_RADIUS = 3;

const upwardPorts = {
    top: { x: 25, y: 5, dir: UP },
    bottomLeft: { x: 5, y: 40, dir: DOWN },
    bottomMiddle: { x: 25, y: 40, dir: DOWN },
    bottomRight: { x: 45, y: 40, dir: DOWN },
};

const downwardPorts = {
    bottom: { x: 25, y: 45, dir: DOWN },
    topLeft: { x: 5, y: 10, dir: UP },
    topMiddle: { x: 25, y: 10, dir: UP },
    topRight: { x: 45, y: 10, dir: UP },
};

// The dot: its stems and legs end STEM above and below its centre, the legs
// LEG to either side, as the stubs of \afdu, \afcdd and friends do. The legs
// line up with the triangles' corners and the interactions' legs (x = 5, 45),
// so legs joined across atoms run straight.
const CIRCLE_R = 7;
const STEM = 15;
const LEG = 20;
const [TOP_Y, BOTTOM_Y] = [25 - STEM, 25 + STEM];
const [LEFT_X, RIGHT_X] = [25 - LEG, 25 + LEG];

/**
 * A leg stub from the dot's centre (hidden under the dot) out to a leg port,
 * arriving vertically so the edge carries straight on.
 */
const legStub = (x, y) => {
    const side = Math.sign(x - 25);
    const vertical = Math.sign(y - 25);
    return `M25 25 C${25 + side * 4} ${25 + vertical * 7} ${x} ${25 + vertical * 8} ${x} ${y}`;
};

/**
 * @constant ATOM_GEOMETRY
 * The single source of truth for each atom type, in its 50×50 local box
 * (centre at 25,25):
 *
 * - shape: what it draws. kind is 'polygon' (points), 'path' (d) or
 *   'circle' (cx, cy, r).
 * - ports: where its named ports sit, and `dir`, the way the port's stub
 *   leaves in the macro (UP or DOWN, matching STUB_ENDS in toExportModel).
 *   Edges leave each port in that direction. Port names are the NODE_TYPES
 *   the shapeLogic files read.
 * - portSets: the largest sets of ports the atom's macros draw together (see
 *   shapeLogic). A port is offered only while the ports in use, plus it,
 *   still fit inside one of these.
 * - stubs (optional): a line drawn from the shape to a port once it is in
 *   use, for ports that sit away from the shape.
 * - portRadius (optional): the size of the port discs, PORT_RADIUS by default.
 * - marker (optional): true for a mark that exports no macro of its own (an
 *   open end). It has no key letter, snaps to half squares (where stubs
 *   end) rather than grid points, and is picked by a small area around it.
 */
export const ATOM_GEOMETRY = {
    upwardTriangle: {
        shape: { kind: "polygon", points: UPWARD_POINTS, filled: false },
        ports: upwardPorts,
        portSets: [["top", "bottomLeft", "bottomRight"], ["bottomMiddle"]],
    },
    upwardTriangleFilled: {
        shape: { kind: "polygon", points: UPWARD_POINTS, filled: true },
        ports: upwardPorts,
        portSets: [["top", "bottomLeft", "bottomRight"], ["bottomMiddle"]],
    },
    downwardTriangle: {
        shape: { kind: "polygon", points: DOWNWARD_POINTS, filled: false },
        ports: downwardPorts,
        portSets: [["bottom", "topLeft", "topRight"], ["topMiddle"]],
    },
    downwardTriangleFilled: {
        shape: { kind: "polygon", points: DOWNWARD_POINTS, filled: true },
        ports: downwardPorts,
        portSets: [["bottom", "topLeft", "topRight"], ["topMiddle"]],
    },
    // Interactions follow their macros: \afiu is a cup whose legs go up,
    // \afid a cap whose legs go down. Both legs end vertically at x = 5, 45 to
    // align with coupling legs.
    upwardCurvedLine: {
        shape: { kind: "path", d: "M5 14 C5 33 45 33 45 14", filled: false },
        ports: { left: { x: 5, y: 14, dir: UP }, right: { x: 45, y: 14, dir: UP } },
        portSets: [["left", "right"]],
    },
    downwardCurvedLine: {
        shape: { kind: "path", d: "M5 36 C5 17 45 17 45 36", filled: false },
        ports: { left: { x: 5, y: 36, dir: DOWN }, right: { x: 45, y: 36, dir: DOWN } },
        portSets: [["left", "right"]],
    },
    circleFilled: {
        shape: { kind: "circle", cx: 25, cy: 25, r: CIRCLE_R, filled: true },
        ports: {
            top: { x: 25, y: TOP_Y, dir: UP },
            topLeft: { x: LEFT_X, y: TOP_Y, dir: UP },
            topRight: { x: RIGHT_X, y: TOP_Y, dir: UP },
            bottom: { x: 25, y: BOTTOM_Y, dir: DOWN },
            bottomLeft: { x: LEFT_X, y: BOTTOM_Y, dir: DOWN },
            bottomRight: { x: RIGHT_X, y: BOTTOM_Y, dir: DOWN },
        },
        portSets: [["top", "bottomLeft", "bottomRight"], ["bottom", "topLeft", "topRight"]],
        stubs: {
            top: `M25 25 V${TOP_Y}`,
            topLeft: legStub(LEFT_X, TOP_Y),
            topRight: legStub(RIGHT_X, TOP_Y),
            bottom: `M25 25 V${BOTTOM_Y}`,
            bottomLeft: legStub(LEFT_X, BOTTOM_Y),
            bottomRight: legStub(RIGHT_X, BOTTOM_Y),
        },
        portRadius: 2.2,
    },
    // An open end: where an edge stops without an atom, as the free ends of
    // a flow's inputs and outputs do. An edge can arrive from below (its
    // bottom port) and another leave upwards (its top port), so a line can
    // run through it, or a dotted arc can close the line off. Exports nothing.
    openEnd: {
        shape: { kind: "circle", cx: 25, cy: 25, r: 3, filled: false, guide: true },
        ports: { top: { x: 25, y: 22, dir: UP }, bottom: { x: 25, y: 28, dir: DOWN } },
        portSets: [["top", "bottom"]],
        stubs: { top: "M25 25 V22", bottom: "M25 25 V28" },
        portRadius: 1.8,
        marker: true,
    },
    // Barred wire endpoints (\afbd, \afbu) and vertical ellipsis (\afvdj).
    // Like openEnd they sit on stub ends, so they snap finely and use a
    // compact selection box, but they export their own macros.
    barDown: {
        shape: { kind: "path", d: "M18 25 H32 M25 25 V20", filled: false },
        ports: { top: { x: 25, y: 20, dir: UP } },
        portSets: [["top"]],
        portRadius: 1.8,
        noStub: true,
        snap: "half",
        compact: true,
    },
    barUp: {
        shape: { kind: "path", d: "M18 25 H32 M25 25 V30", filled: false },
        ports: { bottom: { x: 25, y: 30, dir: DOWN } },
        portSets: [["bottom"]],
        portRadius: 1.8,
        noStub: true,
        snap: "half",
        compact: true,
    },
    verticalEllipsis: {
        shape: { kind: "dots", points: [[25, 20], [25, 25], [25, 30]], r: 1.1 },
        ports: { top: { x: 25, y: 19, dir: UP }, bottom: { x: 25, y: 31, dir: DOWN } },
        portSets: [["top", "bottom"]],
        portRadius: 1.8,
        noStub: true,
        snap: "quarter",
        compact: true,
    },
};

/**
 * Vertical dual mapping for flipping atoms or the whole sheet (manual p. 31).
 */
export const VERTICAL_DUAL_ATOM = {
    upwardTriangle: "downwardTriangle",
    downwardTriangle: "upwardTriangle",
    upwardTriangleFilled: "downwardTriangleFilled",
    downwardTriangleFilled: "upwardTriangleFilled",
    upwardCurvedLine: "downwardCurvedLine",
    downwardCurvedLine: "upwardCurvedLine",
    barUp: "barDown",
    barDown: "barUp",
};

/**
 * Vertical dual mapping for port names when an atom is flipped vertically.
 */
export const VERTICAL_DUAL_PORT = {
    top: "bottom",
    bottom: "top",
    topLeft: "bottomLeft",
    bottomLeft: "topLeft",
    topRight: "bottomRight",
    bottomRight: "topRight",
    topMiddle: "bottomMiddle",
    bottomMiddle: "topMiddle",
    left: "left",
    right: "right",
};

/** @returns {boolean} whether `type` is a known atom type */
export const isAtomType = (type) => Object.prototype.hasOwnProperty.call(ATOM_GEOMETRY, type);

/** @returns {boolean} whether `type` is a marker (exports no macro; see ATOM_GEOMETRY) */
export const isMarker = (type) => isAtomType(type) && ATOM_GEOMETRY[type].marker === true;

/** @returns {boolean} whether `type` has no stub of its own (edges reach (0,0) directly) */
export const isNoStub = (type) => isAtomType(type) && (ATOM_GEOMETRY[type].marker === true || ATOM_GEOMETRY[type].noStub === true);

/** @returns {boolean} whether `type` uses the compact selection box (markers and small structural marks) */
export const isCompactMark = (type) => isAtomType(type) && (ATOM_GEOMETRY[type].marker === true || ATOM_GEOMETRY[type].compact === true);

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
 * The way a port's stub leaves its atom.
 *
 * @returns {number|null} UP (-1) or DOWN (1), as the sign of world y; null if unknown
 */
export const portDirection = (atom, port) => {
    const geometry = atom && ATOM_GEOMETRY[atom.type];
    const local = geometry && geometry.ports[port];
    return local ? local.dir : null;
};

/**
 * Whether `port` can join the ports already in use on an atom and still leave
 * a combination one of the atom's macros draws.
 *
 * @param {string[][]} portSets - ATOM_GEOMETRY[type].portSets
 * @param {Set<string>} inUse - the atom's ports already holding an edge
 * @param {string} port
 *
 * @returns {boolean}
 */
export const canAddPort = (portSets, inUse, port) =>
    portSets.some(set => set.includes(port) && [...inUse].every(used => set.includes(used)));

/**
 * The ports an edge can't attach to, as "atomId:port" keys: those already
 * holding an edge, and those that would give their atom a combination of
 * ports no macro draws (a dot's top with its top-left leg, say).
 *
 * @param {Object} graph
 *
 * @returns {Set<string>}
 */
export const unavailablePorts = (graph) => {
    const inUse = {};
    Object.values(graph.edges).forEach(edge => {
        [edge.from, edge.to].forEach(end => {
            if (!inUse[end.atom]) inUse[end.atom] = new Set();
            inUse[end.atom].add(end.port);
        });
    });
    const blocked = new Set();
    Object.values(graph.atoms).forEach(atom => {
        const geometry = ATOM_GEOMETRY[atom.type];
        const used = inUse[atom.id] || new Set();
        Object.keys(geometry.ports).forEach(port => {
            if (used.has(port) || !canAddPort(geometry.portSets, used, port)) blocked.add(`${atom.id}:${port}`);
        });
    });
    return blocked;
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
 * Converts a point in the chord frame ({t, n}, both as fractions of the chord
 * length) to a world point. Edges store their handles in the port frame
 * (below); the chord frame is for classifying curves and reading old saves.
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

/*
 * Edge handles live in the port frame of their own end: h1 at the edge's
 * `from` port, h2 at its `to` port. `t` runs along the port's direction (up
 * or down, the way its stub leaves the atom) and `n` sideways (+x, right),
 * both as fractions of the edge's span (handleSpan). So an edge with n = 0 at
 * both ends leaves each port the way its leg points, and stays that way, as
 * a straight drop or an S-shaped jump, however its atoms move.
 */

/** Smallest span an edge's handles scale by, so an edge between level ports still has room to turn. */
export const MIN_HANDLE_SPAN = GRID / 2;

/** What an edge's handles scale by: the height between its ends, at least MIN_HANDLE_SPAN. */
export const handleSpan = (p0, p3) => Math.max(Math.abs(p3.y - p0.y), MIN_HANDLE_SPAN);

/**
 * World point of a handle in the port frame.
 *
 * @param {{t:number, n:number}} handle
 * @param {{x:number, y:number}} port - the port's world position
 * @param {number} dir - UP or DOWN
 * @param {number} span - from handleSpan
 */
export const portHandleToWorld = (handle, port, dir, span) => ({
    x: port.x + handle.n * span,
    y: port.y + dir * handle.t * span,
});

/** Inverse of portHandleToWorld. */
export const worldToPortHandle = (point, port, dir, span) => ({
    t: ((point.y - port.y) * dir) / span,
    n: (point.x - port.x) / span,
});

/** Default handles: each end leaves along its port's direction. */
export const DEFAULT_HANDLES = { h1: { t: 0.4, n: 0 }, h2: { t: 0.4, n: 0 } };

/**
 * World endpoints of an edge, derived from its atoms, with the direction
 * each port leaves in and the span its handles scale by.
 *
 * @returns {{p0, d0:number, p3, d3:number, span:number}|null} null if an atom or port is missing
 */
export const edgeEndpoints = (graph, edge) => {
    const from = graph.atoms[edge.from.atom];
    const to = graph.atoms[edge.to.atom];
    const p0 = portWorld(from, edge.from.port);
    const p3 = portWorld(to, edge.to.port);
    if (!p0 || !p3) return null;
    return { p0, d0: portDirection(from, edge.from.port), p3, d3: portDirection(to, edge.to.port), span: handleSpan(p0, p3) };
};

/**
 * The cubic Bézier between two ports, each left along its direction.
 *
 * @param {Object} ends - from edgeEndpoints
 * @param {{t,n}} h1 - handle at p0, in its port frame
 * @param {{t,n}} h2 - handle at p3, in its port frame
 *
 * @returns {{p0, p1, p2, p3}}
 */
export const portBezier = ({ p0, d0, p3, d3, span }, h1, h2) => ({
    p0,
    p1: portHandleToWorld(h1, p0, d0, span),
    p2: portHandleToWorld(h2, p3, d3, span),
    p3,
});

/**
 * The cubic Bézier of an edge in world space.
 *
 * @returns {{p0, p1, p2, p3}|null}
 */
export const edgeBezier = (graph, edge) => {
    const ends = edgeEndpoints(graph, edge);
    return ends ? portBezier(ends, edge.h1, edge.h2) : null;
};

/**
 * The curve shown while an edge is being drawn: it leaves its port the way
 * a finished edge would, and arrives at the target port the same way (or
 * straight at the pointer when there is no target yet).
 *
 * @param {{x,y}} origin - the start port's world position
 * @param {number} dir - its direction
 * @param {{x,y}} to - the target port or the pointer
 * @param {number|null} toDir - the target port's direction, or null
 *
 * @returns {{p0, p1, p2, p3}}
 */
export const draftBezier = (origin, dir, to, toDir) => {
    const ends = { p0: origin, d0: dir, p3: to, d3: toDir || 0, span: handleSpan(origin, to) };
    return portBezier(ends, DEFAULT_HANDLES.h1, toDir ? DEFAULT_HANDLES.h2 : { t: 0, n: 0 });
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

/** Approximate arc length of a cubic Bézier, from a polyline of `samples` chords. */
export const bezierLength = (b, samples = 16) => {
    let total = 0;
    let prev = b.p0;
    for (let i = 1; i <= samples; i++) {
        const p = bezierPoint(b, i / samples);
        total += distance(prev, p);
        prev = p;
    }
    return total;
};

/** Extra samples inside each tapered end, so the pinch is smooth on long edges. */
const TAPER_SAMPLES = 8;

/**
 * SVG path data for a curve offset sideways by `offset` world units, sampled
 * along the curve's normals so the two strokes of a double edge stay parallel
 * however the edge bends.
 *
 * With `taper` > 0, the offset eases to zero over roughly the last `taper`
 * world units at each end, so both strokes of a double edge meet at the port
 * rather than straddling it (one on top of the atom's line, one beside it).
 *
 * @param {Object} b - the curve, from edgeBezier
 * @param {number} offset - sideways distance in world units (sign picks the side)
 * @param {number} [samples=32] - evenly spaced samples along the whole curve
 * @param {number} [taper=0] - length of the pinch at each end, in world units
 *
 * @returns {string} SVG path data
 */
export const offsetPath = (b, offset, samples = 32, taper = 0) => {
    const ts = [];
    for (let i = 0; i <= samples; i++) ts.push(i / samples);

    // The pinch, as a fraction of the curve's parameter (at most half of it).
    const ramp = taper > 0 ? Math.min(0.5, taper / Math.max(bezierLength(b), 1e-6)) : 0;
    if (ramp > 0) {
        for (let i = 1; i < TAPER_SAMPLES; i++) {
            ts.push(ramp * i / TAPER_SAMPLES, 1 - ramp * i / TAPER_SAMPLES);
        }
        ts.sort((x, y) => x - y);
    }
    // Smoothstep from 0 at the ends to 1 once past the pinch.
    const weight = (t) => {
        if (ramp === 0) return 1;
        const s = Math.min(1, Math.min(t, 1 - t) / ramp);
        return s * s * (3 - 2 * s);
    };

    const points = ts.map(t => add(bezierPoint(b, t), scale(bezierNormal(b, t), offset * weight(t))));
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
 * - straight: not bent by hand. Either both handles keep to their ports'
 *   directions (n = 0, the default: the edge only follows its legs, and the
 *   export bridges the stub ends as they lie), or both control points lie
 *   (nearly) on the chord.
 * - s-curve / inverted-s-curve: the control points bend to opposite sides
 *   of the chord; s-curve when the one nearer the start is on the positive
 *   (signed-area) side
 * - left-bulge / right-bulge: bends to one side and the curve reaches past
 *   both endpoints horizontally
 * - curved: any other bend
 *
 * @param {Object} edge - with h1 and h2 in their port frames
 * @param {Object} b - the edge's Bézier, from edgeBezier
 *
 * @returns {'straight'|'curved'|'left-bulge'|'right-bulge'|'s-curve'|'inverted-s-curve'}
 */
export const classifyCurvature = (edge, b) => {
    if (Math.abs(edge.h1.n) < STRAIGHT_TOLERANCE && Math.abs(edge.h2.n) < STRAIGHT_TOLERANCE) return "straight";
    const h1 = worldToHandle(b.p1, b.p0, b.p3);
    const h2 = worldToHandle(b.p2, b.p0, b.p3);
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

/** Snap step for markers: half a square, where stubs end (2 export units across, 4 up). */
export const MARKER_STEP = GRID / 2;

/**
 * @constant MARK_STEP
 * Snap step for frames, expansions, labels and vertical ellipsis: a quarter
 * square, which is 1 export unit across and 2 up.
 */
export const MARK_STEP = GRID / 4;

/** The snap step for an atom of `type`: a grid square, half square, or quarter square. */
export const snapStep = (type) => {
    const geometry = isAtomType(type) ? ATOM_GEOMETRY[type] : null;
    if (geometry && geometry.snap === "quarter") return MARK_STEP;
    if (geometry && (geometry.marker || geometry.snap === "half")) return MARKER_STEP;
    return GRID;
};

/** Rounds a world point to where an atom of `type` may sit (or `step` when overridden, e.g. half-squares). */
export const snapAtom = (type, point, step = snapStep(type)) => ({
    x: Math.round(point.x / step) * step + 0,
    y: Math.round(point.y / step) * step + 0,
});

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
 * ring by ring. Used to place new atoms without stacking them. Sub-grid
 * marks (open ends, barred ends, vertical ellipses) go directly on their
 * snapped point so they can sit right beside atoms or on stub ends.
 */
export const freeGridPoint = (graph, point, type) => {
    if (type && snapStep(type) < GRID) return snapAtom(type, point);
    const start = snap(point);
    const taken = new Set(Object.values(graph.atoms).filter(atom => snapStep(atom.type) === GRID).map(atom => {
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

/* ---------- Marquee hit testing ---------- */

const rectsOverlap = (a, b) => a.x1 <= b.x2 && a.x2 >= b.x1 && a.y1 <= b.y2 && a.y2 >= b.y1;
const pointInRect = (p, r) => p.x >= r.x1 && p.x <= r.x2 && p.y >= r.y1 && p.y <= r.y2;
const enclosesRect = (outer, inner) =>
    outer.x1 <= inner.x1 && outer.x2 >= inner.x2 && outer.y1 <= inner.y1 && outer.y2 >= inner.y2;

/** Whether segment a→b intersects axis-aligned rectangle r. */
const segmentIntersectsRect = (a, b, r) => {
    if (pointInRect(a, r) || pointInRect(b, r)) return true;
    let t0 = 0;
    let t1 = 1;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const checks = [[-dx, a.x - r.x1], [dx, r.x2 - a.x], [-dy, a.y - r.y1], [dy, r.y2 - a.y]];
    for (const [p, q] of checks) {
        if (Math.abs(p) < 1e-9) {
            if (q < 0) return false;
        } else {
            const t = q / p;
            if (p < 0) {
                if (t > t1) return false;
                if (t > t0) t0 = t;
            } else {
                if (t < t0) return false;
                if (t < t1) t1 = t;
            }
        }
    }
    return t0 <= t1;
};

/**
 * Returns every item on the sheet touched or enclosed by a marquee rectangle
 * (`{ x1, y1, x2, y2 }` in world space, any corner order). Frames and
 * expansions match only when enclosed or crossed along their borders, so
 * dragging a box inside a large frame selects what is inside it without
 * grabbing the frame itself.
 *
 * @param {Object} graph
 * @param {{x1:number, y1:number, x2:number, y2:number}} rawRect
 *
 * @returns {Array<{kind: string, id: string}>}
 */
export const itemsInRect = (graph, rawRect) => {
    const r = {
        x1: Math.min(rawRect.x1, rawRect.x2),
        y1: Math.min(rawRect.y1, rawRect.y2),
        x2: Math.max(rawRect.x1, rawRect.x2),
        y2: Math.max(rawRect.y1, rawRect.y2),
    };
    const hits = [];
    const atomIds = new Set();

    (graph.order.atoms || []).forEach(id => {
        const atom = graph.atoms[id];
        if (!atom) return;
        const half = isCompactMark(atom.type) ? 14 : 42;
        if (rectsOverlap({ x1: atom.x - half, y1: atom.y - half, x2: atom.x + half, y2: atom.y + half }, r)) {
            hits.push({ kind: "atom", id });
            atomIds.add(id);
        }
    });

    (graph.order.frames || []).forEach(id => {
        const f = graph.frames[id];
        if (!f) return;
        const tl = { x: f.x1, y: f.y1 };
        const tr = { x: f.x2, y: f.y1 };
        const br = { x: f.x2, y: f.y2 };
        const bl = { x: f.x1, y: f.y2 };
        if (enclosesRect(r, f)
            || segmentIntersectsRect(tl, tr, r) || segmentIntersectsRect(tr, br, r)
            || segmentIntersectsRect(br, bl, r) || segmentIntersectsRect(bl, tl, r)) {
            hits.push({ kind: "frame", id });
        }
    });

    (graph.order.expansions || []).forEach(id => {
        const ex = graph.expansions[id];
        if (!ex) return;
        const up = ex.direction === "up";
        const apex = { x: ex.apexX, y: up ? ex.y2 : ex.y1 };
        const left = { x: ex.x1, y: up ? ex.y1 : ex.y2 };
        const right = { x: ex.x2, y: up ? ex.y1 : ex.y2 };
        if (enclosesRect(r, ex)
            || segmentIntersectsRect(apex, left, r)
            || segmentIntersectsRect(left, right, r)
            || segmentIntersectsRect(right, apex, r)) {
            hits.push({ kind: "expansion", id });
        }
    });

    (graph.order.labels || []).forEach(id => {
        const l = graph.labels[id];
        if (!l) return;
        const left = l.side !== "right";
        const width = Math.max(24, (l.text || "label").length * 9 + 8);
        const box = {
            x1: left ? l.x - 7 - width : l.x - 6,
            y1: l.y - 13,
            x2: left ? l.x + 6 : l.x + 7 + width,
            y2: l.y + 13,
        };
        if (rectsOverlap(box, r)) hits.push({ kind: "label", id });
    });

    (graph.order.edges || []).forEach(id => {
        const edge = graph.edges[id];
        if (!edge) return;
        if (atomIds.has(edge.from.atom) && atomIds.has(edge.to.atom)) {
            hits.push({ kind: "edge", id });
            return;
        }
        const b = edgeBezier(graph, edge);
        if (!b) return;
        const SAMPLES = 12;
        let prev = b.p0;
        for (let i = 1; i <= SAMPLES; i++) {
            const next = bezierPoint(b, i / SAMPLES);
            if (segmentIntersectsRect(prev, next, r)) {
                hits.push({ kind: "edge", id });
                return;
            }
            prev = next;
        }
    });

    return hits;
};

/**
 * Picks a grid-aligned offset `(dx, dy)` for duplicating `atomIds` so none of
 * the cloned full-grid atoms land directly on top of an existing atom.
 *
 * @param {Object} graph
 * @param {Array<string>} atomIds
 *
 * @returns {{dx: number, dy: number}}
 */
export const duplicateOffset = (graph, atomIds = []) => {
    const moving = atomIds
        .map(id => graph.atoms[id])
        .filter(a => a && snapStep(a.type) === GRID)
        .map(snap);
    if (moving.length === 0) return { dx: GRID, dy: GRID };

    const taken = new Set(
        Object.values(graph.atoms)
            .filter(a => snapStep(a.type) === GRID)
            .map(a => {
                const s = snap(a);
                return `${s.x},${s.y}`;
            })
    );

    const candidates = [{ dx: GRID, dy: GRID }, { dx: GRID, dy: 0 }, { dx: 0, dy: GRID }];
    for (let ring = 2; ring <= 6; ring++) {
        candidates.push({ dx: ring * GRID, dy: GRID }, { dx: GRID, dy: ring * GRID }, { dx: ring * GRID, dy: 0 });
    }
    const found = candidates.find(({ dx, dy }) =>
        moving.every(a => !taken.has(`${a.x + dx},${a.y + dy}`))
    );
    return found || { dx: GRID, dy: GRID };
};

/**
 * Axis-aligned bounding box around every placed atom, edge curve, frame,
 * expansion and label in world units, or `null` when the sheet is empty.
 *
 * @param {Object} graph
 *
 * @returns {{x1:number, y1:number, x2:number, y2:number, width:number, height:number, cx:number, cy:number}|null}
 */
export const graphBounds = (graph) => {
    let x1 = Infinity;
    let y1 = Infinity;
    let x2 = -Infinity;
    let y2 = -Infinity;
    const expand = (minX, minY, maxX, maxY) => {
        if (minX < x1) x1 = minX;
        if (minY < y1) y1 = minY;
        if (maxX > x2) x2 = maxX;
        if (maxY > y2) y2 = maxY;
    };

    Object.values(graph.atoms || {}).forEach(a => {
        const half = isCompactMark(a.type) ? 18 : 56;
        expand(a.x - half, a.y - half, a.x + half, a.y + half);
    });
    Object.values(graph.frames || {}).forEach(f => expand(f.x1, f.y1, f.x2, f.y2));
    Object.values(graph.expansions || {}).forEach(ex => expand(ex.x1, ex.y1, ex.x2, ex.y2));
    Object.values(graph.labels || {}).forEach(l => {
        const left = l.side !== "right";
        const width = Math.max(24, (l.text || "label").length * 9 + 8);
        expand(left ? l.x - 7 - width : l.x - 6, l.y - 13, left ? l.x + 6 : l.x + 7 + width, l.y + 13);
    });
    Object.values(graph.edges || {}).forEach(edge => {
        const b = edgeBezier(graph, edge);
        if (!b) return;
        const xs = [b.p0.x, b.p1.x, b.p2.x, b.p3.x];
        const ys = [b.p0.y, b.p1.y, b.p2.y, b.p3.y];
        expand(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys));
    });

    if (!Number.isFinite(x1)) return null;
    return {
        x1,
        y1,
        x2,
        y2,
        width: Math.max(1, x2 - x1),
        height: Math.max(1, y2 - y1),
        cx: (x1 + x2) / 2,
        cy: (y1 + y2) / 2,
    };
};
