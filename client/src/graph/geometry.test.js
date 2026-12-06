import {
    ATOM_GEOMETRY, ATOM_SCALE, GRID,
    portWorld, nearestPort, occupiedPorts,
    handleToWorld, worldToHandle, edgeBezier, bezierPoint,
    classifyCurvature, snap, toGrid, freeGridPoint, offsetPath,
    unavailablePorts, portHandleToWorld, worldToPortHandle, itemsInRect,
    duplicateOffset, graphBounds, UP,
} from "./geometry";
import { emptyGraph, createEdge } from "./model";
import { STUB_ENDS } from "./toExportModel";

const graphWith = (atoms, edges = []) => {
    const graph = emptyGraph();
    atoms.forEach(atom => { graph.atoms[atom.id] = atom; graph.order.atoms.push(atom.id); });
    edges.forEach(edge => { graph.edges[edge.id] = edge; graph.order.edges.push(edge.id); });
    return graph;
};

describe("ports", () => {
    it("names triangle corners by where they are", () => {
        const up = ATOM_GEOMETRY.upwardTriangle.ports;
        expect(up.bottomLeft.x).toBeLessThan(up.bottomRight.x);
        const down = ATOM_GEOMETRY.downwardTriangle.ports;
        expect(down.topLeft.x).toBeLessThan(down.topRight.x);
        expect(down.bottom.y).toBeGreaterThan(down.topMiddle.y);
    });

    it("places ports relative to the atom centre", () => {
        const atom = { id: "a", type: "upwardTriangle", x: 200, y: -100 };
        expect(portWorld(atom, "top")).toEqual({ x: 200, y: -100 + (5 - 25) * ATOM_SCALE });
        expect(portWorld(atom, "nope")).toBeNull();
    });

    it("finds the nearest free port on another atom", () => {
        const a = { id: "a", type: "upwardTriangle", x: 0, y: 0 };
        const b = { id: "b", type: "downwardTriangle", x: 0, y: -200 };
        const graph = graphWith([a, b]);
        const bottom = portWorld(b, "bottom");
        expect(nearestPort(graph, { x: bottom.x + 3, y: bottom.y }, 10, { excludeAtom: "a" }))
            .toMatchObject({ atom: "b", port: "bottom" });
        expect(nearestPort(graph, { x: bottom.x + 30, y: bottom.y }, 10)).toBeNull();
        const occupied = new Set(["b:bottom"]);
        expect(nearestPort(graph, bottom, 10, { occupied })).toBeNull();
    });

    it("offers only ports that a macro can draw with the ports in use", () => {
        const dot = { id: "d", type: "circleFilled", x: 0, y: 0 };
        const up = { id: "u", type: "upwardTriangle", x: 0, y: -200 };
        const free = (graph, atom) => Object.keys(ATOM_GEOMETRY[atom.type].ports)
            .filter(port => !unavailablePorts(graph).has(`${atom.id}:${port}`)).sort();

        expect(free(graphWith([dot, up]), dot)).toHaveLength(6);

        // The dot's top is in use: only its bottom legs can join it (\afcud).
        const topUsed = graphWith([dot, up], [createEdge("e", { atom: "d", port: "top" }, { atom: "u", port: "bottomMiddle" })]);
        expect(free(topUsed, dot)).toEqual(["bottomLeft", "bottomRight"]);
        // The triangle's bottom middle (\afau) takes nothing else.
        expect(free(topUsed, up)).toEqual([]);

        // One top leg in use: the other leg, or the bottom stem (\afcdd).
        const legUsed = graphWith([dot, up], [createEdge("e", { atom: "d", port: "topLeft" }, { atom: "u", port: "bottomLeft" })]);
        expect(free(legUsed, dot)).toEqual(["bottom", "topRight"]);
        expect(free(legUsed, up)).toEqual(["bottomRight", "top"]);
    });

    it("lists occupied ports", () => {
        const graph = graphWith(
            [{ id: "a", type: "upwardTriangle", x: 0, y: 0 }, { id: "b", type: "downwardTriangle", x: 0, y: -200 }],
            [createEdge("e", { atom: "a", port: "top" }, { atom: "b", port: "bottom" })]
        );
        expect([...occupiedPorts(graph)].sort()).toEqual(["a:top", "b:bottom"]);
        expect(occupiedPorts(graph, "e").size).toBe(0);
    });
});

describe("edges", () => {
    const a = { id: "a", type: "upwardTriangle", x: 0, y: 0 };
    const b = { id: "b", type: "downwardTriangle", x: 300, y: -300 };

    it("round-trips handles through the chord frame", () => {
        const p0 = { x: 10, y: 20 };
        const p3 = { x: 110, y: -80 };
        const world = { x: 70, y: 0 };
        const handle = worldToHandle(world, p0, p3);
        const back = handleToWorld(handle, p0, p3);
        expect(back.x).toBeCloseTo(world.x);
        expect(back.y).toBeCloseTo(world.y);
    });

    it("starts and ends exactly on the ports", () => {
        const edge = createEdge("e", { atom: "a", port: "top" }, { atom: "b", port: "bottom" });
        const graph = graphWith([a, b], [edge]);
        const bez = edgeBezier(graph, edge);
        expect(bezierPoint(bez, 0)).toEqual(portWorld(a, "top"));
        const end = bezierPoint(bez, 1);
        expect(end.x).toBeCloseTo(portWorld(b, "bottom").x);
        expect(end.y).toBeCloseTo(portWorld(b, "bottom").y);
    });

    it("keeps each handle in its own port's frame when an atom moves", () => {
        const edge = { ...createEdge("e", { atom: "a", port: "top" }, { atom: "b", port: "bottom" }), h1: { t: 0.2, n: 0.3 }, h2: { t: 0.5, n: -0.1 } };
        const before = edgeBezier(graphWith([a, b], [edge]), edge);
        const moved = edgeBezier(graphWith([a, { ...b, x: 500 }], [edge]), edge);
        expect(moved.p3.x - before.p3.x).toBeCloseTo(200);
        // Moving sideways keeps the span, so h1 stays put and h2 travels with its port.
        expect(moved.p1).toEqual(before.p1);
        expect(moved.p2.x - moved.p3.x).toBeCloseTo(before.p2.x - before.p3.x);
        expect(moved.p2.y - moved.p3.y).toBeCloseTo(before.p2.y - before.p3.y);
    });

    it("leaves each port the way its leg points", () => {
        // a's top leaves upwards; b's bottom leaves downwards. Offset sideways,
        // the default edge is an S whose ends are vertical.
        const edge = createEdge("e", { atom: "a", port: "top" }, { atom: "b", port: "bottom" });
        const bez = edgeBezier(graphWith([a, b], [edge]), edge);
        expect(bez.p1.x).toBeCloseTo(bez.p0.x);
        expect(bez.p1.y).toBeLessThan(bez.p0.y);
        expect(bez.p2.x).toBeCloseTo(bez.p3.x);
        expect(bez.p2.y).toBeGreaterThan(bez.p3.y);
        // Followed, not bent: the export bridges the stubs as they lie.
        expect(classifyCurvature(edge, bez)).toBe("straight");
    });

    it("gives every port a direction that matches its stub in the export", () => {
        Object.entries(ATOM_GEOMETRY).forEach(([type, geometry]) => {
            Object.entries(geometry.ports).forEach(([port, p]) => {
                // Markers and stubless marks (\afbd, \afbu) have no stubs.
                if (geometry.marker || geometry.noStub) return;
                // Export y points up, world y down.
                expect([type, port, p.dir]).toEqual([type, port, -Math.sign(STUB_ENDS[type][port][1])]);
            });
        });
    });

    it("round-trips handles through the port frame", () => {
        const port = { x: 10, y: 20 };
        const world = { x: 70, y: -40 };
        const back = portHandleToWorld(worldToPortHandle(world, port, UP, 150), port, UP, 150);
        expect(back.x).toBeCloseTo(world.x);
        expect(back.y).toBeCloseTo(world.y);
    });

    it("draws double edges as sampled offset paths", () => {
        const edge = createEdge("e", { atom: "a", port: "top" }, { atom: "b", port: "bottom" });
        const d = offsetPath(edgeBezier(graphWith([a, b], [edge]), edge), 4, 8);
        expect(d.startsWith("M")).toBe(true);
        expect(d.split("L")).toHaveLength(9);
    });

    it("pinches a tapered double edge onto its ports", () => {
        const edge = createEdge("e", { atom: "a", port: "top" }, { atom: "b", port: "bottom" });
        const bezier = edgeBezier(graphWith([a, b], [edge]), edge);
        const points = offsetPath(bezier, 4, 32, 14).slice(1).split("L")
            .map(s => s.split(",").map(Number));
        const [first, last] = [points[0], points[points.length - 1]];
        // Both ends sit on the ports themselves, not 4 units beside them.
        expect(first[0]).toBeCloseTo(bezier.p0.x);
        expect(first[1]).toBeCloseTo(bezier.p0.y);
        expect(last[0]).toBeCloseTo(bezier.p3.x);
        expect(last[1]).toBeCloseTo(bezier.p3.y);
        // The middle keeps the full offset.
        const mid = bezierPoint(bezier, 0.5);
        const middle = points[Math.floor(points.length / 2)];
        expect(Math.hypot(middle[0] - mid.x, middle[1] - mid.y)).toBeCloseTo(4);
    });
});

describe("classifyCurvature", () => {
    // A vertical edge from bottom to top, as most flow edges are.
    const bez = (h1, h2) => {
        const p0 = { x: 0, y: 200 };
        const p3 = { x: 0, y: 0 };
        return { edge: { h1, h2 }, b: { p0, p1: handleToWorld(h1, p0, p3), p2: handleToWorld(h2, p0, p3), p3 } };
    };
    const classify = (h1, h2) => { const { edge, b } = bez(h1, h2); return classifyCurvature(edge, b); };

    it("calls handles on the chord straight", () => {
        expect(classify({ t: 1 / 3, n: 0 }, { t: 2 / 3, n: 0.02 })).toBe("straight");
    });

    it("tells left and right bulges apart", () => {
        // Chord points up (0,-1); the normal (-u.y, u.x) = (1, 0) points right.
        expect(classify({ t: 0.3, n: 0.4 }, { t: 0.7, n: 0.4 })).toBe("right-bulge");
        expect(classify({ t: 0.3, n: -0.4 }, { t: 0.7, n: -0.4 })).toBe("left-bulge");
    });

    it("tells S-curves from inverted S-curves, whichever end was drawn first", () => {
        expect(classify({ t: 0.3, n: 0.4 }, { t: 0.7, n: -0.4 })).toBe("s-curve");
        expect(classify({ t: 0.3, n: -0.4 }, { t: 0.7, n: 0.4 })).toBe("inverted-s-curve");
        // Reversing the edge flips the normal and swaps which handle is near the start.
        const p0 = { x: 0, y: 0 };
        const p3 = { x: 0, y: 200 };
        const forward = bez({ t: 0.3, n: 0.4 }, { t: 0.7, n: -0.4 }).b;
        const h1 = worldToHandle(forward.p2, p0, p3);
        const h2 = worldToHandle(forward.p1, p0, p3);
        expect(classifyCurvature({ h1, h2 }, { p0, p1: forward.p2, p2: forward.p1, p3 })).toBe("s-curve");
    });

    it("calls a sideways bend on a horizontal edge curved", () => {
        const p0 = { x: 0, y: 0 };
        const p3 = { x: 200, y: 0 };
        const edge = { h1: { t: 0.3, n: -0.3 }, h2: { t: 0.7, n: -0.3 } };
        const b = { p0, p1: handleToWorld(edge.h1, p0, p3), p2: handleToWorld(edge.h2, p0, p3), p3 };
        expect(classifyCurvature(edge, b)).toBe("curved");
    });
});

describe("grid", () => {
    it("snaps to grid points and exports with y up", () => {
        expect(snap({ x: 149, y: -51 })).toEqual({ x: 100, y: -100 });
        expect(toGrid({ x: 200, y: -100 })).toEqual({ x: 2, y: 1 });
        expect(toGrid({ x: -20, y: 20 })).toEqual({ x: 0, y: 0 });
        expect(Object.is(toGrid({ x: -20, y: 20 }).x, -0)).toBe(false);
    });

    it("finds a free grid point near a taken one", () => {
        const graph = graphWith([{ id: "a", type: "circleFilled", x: 0, y: 0 }]);
        const free = freeGridPoint(graph, { x: 10, y: 0 });
        expect(Math.abs(free.x) + Math.abs(free.y)).toBe(GRID);
        expect(freeGridPoint(graph, { x: 290, y: 10 })).toEqual({ x: 300, y: 0 });
    });
});

describe("itemsInRect", () => {
    it("selects items inside a marquee box without grabbing an enclosing outer frame", () => {
        const graph = {
            ...graphWith(
                [
                    { id: "a", type: "upwardTriangle", x: 0, y: 0 },
                    { id: "b", type: "downwardTriangle", x: 0, y: -200 },
                    { id: "far", type: "circleFilled", x: 500, y: 0 },
                ],
                [createEdge("e", { atom: "a", port: "top" }, { atom: "b", port: "bottom" })]
            ),
            frames: {
                outer: { id: "outer", x1: -200, y1: -350, x2: 200, y2: 150, background: false },
            },
            expansions: {
                ex: { id: "ex", x1: -60, y1: -240, x2: 60, y2: -160, apexX: 0, direction: "down" },
            },
            labels: {
                lbl: { id: "lbl", x: 25, y: -100, text: "x", side: "right" },
            },
            order: {
                atoms: ["a", "b", "far"],
                edges: ["e"],
                frames: ["outer"],
                expansions: ["ex"],
                labels: ["lbl"],
            },
        };

        // Inside `outer`, selecting a, b, ex, lbl, e — but NOT `outer` and NOT `far`.
        const innerHits = itemsInRect(graph, { x1: -80, y1: -250, x2: 80, y2: 50 });
        expect(innerHits).toEqual([
            { kind: "atom", id: "a" },
            { kind: "atom", id: "b" },
            { kind: "expansion", id: "ex" },
            { kind: "label", id: "lbl" },
            { kind: "edge", id: "e" },
        ]);

        // Crossing `outer`'s border includes `outer`.
        const borderHits = itemsInRect(graph, { x1: 180, y1: -100, x2: 240, y2: 0 });
        expect(borderHits).toEqual([{ kind: "frame", id: "outer" }]);

        // Crossing only an edge's curve selects that edge.
        const edgeOnlyHits = itemsInRect(graph, { x1: -10, y1: -110, x2: 10, y2: -90 });
        expect(edgeOnlyHits).toEqual([{ kind: "edge", id: "e" }]);
    });
});

describe("duplicateOffset and graphBounds", () => {
    it("skips offsets where duplicated atoms would land on occupied grid points", () => {
        const graph = graphWith([
            { id: "a", type: "upwardTriangle", x: 0, y: 0 },
            { id: "blocker", type: "circleFilled", x: GRID, y: GRID },
        ]);
        expect(duplicateOffset(graph, ["a"])).toEqual({ dx: GRID, dy: 0 });
    });

    it("computes bounding box and centre across placed items", () => {
        expect(graphBounds(emptyGraph())).toBeNull();
        const graph = graphWith([
            { id: "a", type: "upwardTriangle", x: 0, y: 0 },
            { id: "b", type: "downwardTriangle", x: 200, y: 0 },
        ]);
        const bounds = graphBounds(graph);
        expect(bounds.cx).toBe(100);
        expect(bounds.cy).toBe(0);
        expect(bounds.width).toBeGreaterThan(200);
    });
});
