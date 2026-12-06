import {
    ATOM_GEOMETRY, ATOM_SCALE, GRID,
    portWorld, nearestPort, occupiedPorts,
    handleToWorld, worldToHandle, edgeBezier, bezierPoint,
    classifyCurvature, snap, toGrid, freeGridPoint, offsetPath,
} from "./geometry";
import { emptyGraph, createEdge } from "./model";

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

    it("keeps its shape when an atom moves", () => {
        const edge = { ...createEdge("e", { atom: "a", port: "top" }, { atom: "b", port: "bottom" }), h1: { t: 0.2, n: 0.3 }, h2: { t: 0.8, n: 0.3 } };
        const before = edgeBezier(graphWith([a, b], [edge]), edge);
        const moved = edgeBezier(graphWith([a, { ...b, x: 500 }], [edge]), edge);
        expect(moved.p3.x - before.p3.x).toBeCloseTo(200);
        // Same handles relative to the new chord.
        expect(worldToHandle(moved.p1, moved.p0, moved.p3).n).toBeCloseTo(0.3);
        expect(worldToHandle(moved.p2, moved.p0, moved.p3).t).toBeCloseTo(0.8);
    });

    it("draws double edges as sampled offset paths", () => {
        const edge = createEdge("e", { atom: "a", port: "top" }, { atom: "b", port: "bottom" });
        const d = offsetPath(edgeBezier(graphWith([a, b], [edge]), edge), 4, 8);
        expect(d.startsWith("M")).toBe(true);
        expect(d.split("L")).toHaveLength(9);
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
