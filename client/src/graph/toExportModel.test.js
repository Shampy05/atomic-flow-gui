import { toExportModel, STUB_ENDS } from "./toExportModel";
import { ATOM_GEOMETRY, LOCAL_SIZE } from "./geometry";
import { graphReducer } from "./reducer";
import { emptyGraph } from "./model";
import { exportToLatex, latexEntries } from "../latexExportLogic";

const build = (actions) => actions.reduce(graphReducer, emptyGraph());
const atomAt = (id, atomType, x, y) => ({ type: "addAtom", id, atomType, x, y });
const edgeOf = (id, a, pa, b, pb) => [{ type: "addEdge", id, from: { atom: a, port: pa }, to: { atom: b, port: pb } }];

describe("toExportModel", () => {
    it("knows a stub end for every port, on the same side the port sits on the sheet", () => {
        Object.entries(ATOM_GEOMETRY).forEach(([type, { ports }]) => {
            expect(Object.keys(STUB_ENDS[type]).sort()).toEqual(Object.keys(ports).sort());
            Object.entries(ports).forEach(([port, local]) => {
                const [x, y] = STUB_ENDS[type][port];
                // Markers and stubless marks reach the point itself: no stub.
                if (ATOM_GEOMETRY[type].marker || ATOM_GEOMETRY[type].noStub) return expect([x, y]).toEqual([0, 0]);
                // Sheet y points down, \\af y up.
                expect([type, port, Math.sign(y)]).toEqual([type, port, -Math.sign(local.y - LOCAL_SIZE / 2)]);
                if (x !== 0) expect([type, port, Math.sign(x)]).toEqual([type, port, Math.sign(local.x - LOCAL_SIZE / 2)]);
            });
        });
    });

    it("exports atom positions in \\af units (4 across, 8 up per square) with y up", () => {
        const graph = build([
            { type: "addAtom", id: "a", atomType: "downwardTriangle", x: -200, y: -100 },
            { type: "addAtom", id: "b", atomType: "circleFilled", x: 200, y: -200 },
        ]);
        expect(exportToLatex(...Object.values(toExportModel(graph))))
            .toBe("\\af{\n(-8,8)*{\\afadn};\n(8,16)*{\\afd}}");
    });

    it("gives edges their atoms, ports and curvature", () => {
        const graph = build([
            { type: "addAtom", id: "a", atomType: "upwardTriangle", x: 0, y: 0 },
            { type: "addAtom", id: "b", atomType: "downwardTriangle", x: 0, y: -200 },
            { type: "addEdge", id: "e", from: { atom: "a", port: "top" }, to: { atom: "b", port: "bottom" } },
        ]);
        const { lines } = toExportModel(graph);
        expect(lines).toHaveLength(1);
        expect(lines[0]).toMatchObject({
            startNode: { svgId: "a", type: "top" },
            endNode: { svgId: "b", type: "bottom" },
            type: "single",
            curvature: "straight",
            ends: [{ x: 0, y: 4 }, { x: 0, y: 12 }],
            gridCoordinates: { x: 0, y: 8 },
        });
    });

    it("chooses atom variants from the edges that touch them", () => {
        const graph = build([
            { type: "addAtom", id: "a", atomType: "upwardTriangle", x: 0, y: 0 },
            { type: "addAtom", id: "b", atomType: "downwardTriangle", x: 0, y: -200 },
            { type: "addEdge", id: "e", from: { atom: "a", port: "top" }, to: { atom: "b", port: "bottom" } },
        ]);
        const { SVGs, lines } = toExportModel(graph);
        const entries = latexEntries(SVGs, lines).map(entry => entry.latex);
        expect(entries[0]).toMatch(/^\(0,0\)\*\{\\afwu /);
        expect(entries[1]).toMatch(/^\(0,16\)\*\{\\afwd /);
    });

    it("doesn't let a curved edge elsewhere change an unconnected atom", () => {
        const graph = build([
            { type: "addAtom", id: "a", atomType: "upwardTriangle", x: 0, y: 0 },
            { type: "addAtom", id: "b", atomType: "downwardTriangle", x: 0, y: -200 },
            { type: "addAtom", id: "lonely", atomType: "upwardTriangle", x: 400, y: 0 },
            { type: "addEdge", id: "e", from: { atom: "a", port: "top" }, to: { atom: "b", port: "bottom" } },
            { type: "setEdgeHandle", id: "e", which: "h1", value: { t: 0.3, n: 0.1 } },
            { type: "setEdgeHandle", id: "e", which: "h2", value: { t: 0.7, n: 0.1 } },
        ]);
        const { SVGs, lines } = toExportModel(graph);
        const lonely = latexEntries(SVGs, lines)[2].latex;
        expect(lonely).toBe("(16,0)*{\\afwun}");
    });

    it("exports bulging edges as their own entries", () => {
        const graph = build([
            { type: "addAtom", id: "a", atomType: "upwardTriangle", x: 0, y: 0 },
            { type: "addAtom", id: "b", atomType: "downwardTriangle", x: 0, y: -300 },
            { type: "addEdge", id: "e", from: { atom: "a", port: "top" }, to: { atom: "b", port: "bottom" } },
            { type: "setEdgeHandle", id: "e", which: "h1", value: { t: 0.3, n: -0.5 } },
            { type: "setEdgeHandle", id: "e", which: "h2", value: { t: 0.7, n: -0.5 } },
        ]);
        const { SVGs, lines } = toExportModel(graph);
        expect(lines[0].curvature).toBe("left-bulge");
        const kinds = latexEntries(SVGs, lines).map(entry => entry.kind);
        expect(kinds).toEqual(["atom", "atom", "edge"]);
    });
});

describe("edge macros", () => {
    // An upward triangle at the origin whose top port joins the bottom port of
    // a downward triangle three squares up and `dx` squares across.
    const bent = (n1, n2, { dx = 0, props } = {}) => build([
        { type: "addAtom", id: "a", atomType: "upwardTriangle", x: 0, y: 0 },
        { type: "addAtom", id: "b", atomType: "downwardTriangle", x: dx * 100, y: -300 },
        { type: "addEdge", id: "e", from: { atom: "a", port: "top" }, to: { atom: "b", port: "bottom" } },
        { type: "setEdgeHandle", id: "e", which: "h1", value: { t: 0.3, n: n1 } },
        { type: "setEdgeHandle", id: "e", which: "h2", value: { t: 0.7, n: n2 } },
        ...(props ? [{ type: "setEdgeProps", id: "e", props }] : []),
    ]);
    const entries = (graph) => {
        const { SVGs, lines } = toExportModel(graph);
        return latexEntries(SVGs, lines).map(entry => entry.latex);
    };
    const edgeEntry = (graph) => {
        const { SVGs, lines } = toExportModel(graph);
        return latexEntries(SVGs, lines).find(entry => entry.kind === "edge").latex;
    };

    it("sizes a curl to join the stub ends: height between them, width twice the bow", () => {
        // Stub ends (0,4) and (0,20); the curve bows about 3.2 units out.
        expect(edgeEntry(bent(-0.5, -0.5))).toBe("(0,12)*{\\afcl 6{16}}");
        expect(edgeEntry(bent(0.5, 0.5))).toBe("(0,12)*{\\afcr 6{16}}");
        expect(edgeEntry(bent(-0.2, -0.2))).toBe("(0,12)*{\\afcl 3{16}}");
    });

    it("sizes a jump to the stub ends and picks its direction from them", () => {
        // Rises to the right: (0,4) to (4,20).
        expect(edgeEntry(bent(0.5, -0.5, { dx: 1 }))).toBe("(2,12)*{\\afjr 4{16}}");
        expect(edgeEntry(bent(-0.5, 0.5, { dx: 1 }))).toBe("(2,12)*{\\afjr 4{16}}");
        // Falls to the right: (0,4) to (-8,20).
        expect(edgeEntry(bent(0.5, -0.5, { dx: -2 }))).toBe("(-4,12)*{\\afjl 8{16}}");
    });

    it("gives coloured and double edges the c and capitalised macros", () => {
        expect(edgeEntry(bent(0.5, -0.5, { dx: 1, props: { color: "red" } }))).toBe("(2,12)*{\\afjrc 4{16}{Red}}");
        expect(edgeEntry(bent(-0.5, -0.5, { props: { style: "double" } }))).toBe("(0,12)*{\\afCl 6{16}}");
        expect(edgeEntry(bent(0.5, 0.5, { props: { style: "double", color: "green" } }))).toBe("(0,12)*{\\afCrc 6{16}{Green}}");
    });

    it("bridges a straight vertical gap between stubs with \\afv", () => {
        expect(edgeEntry(bent(0, 0))).toBe("(0,12)*{\\afv {16}}");
        expect(edgeEntry(bent(0, 0, { props: { color: "red" } }))).toBe("(0,12)*{\\afvc {16}{Red}}");
        expect(edgeEntry(bent(0, 0, { props: { style: "double" } }))).toBe("(0,12)*{\\afV {16}}");
        // Handles within the straight tolerance still give a segment; any real
        // bend on a vertical edge bows past its ends and becomes a curl.
        expect(edgeEntry(bent(0.03, -0.03))).toBe("(0,12)*{\\afv {16}}");
        expect(edgeEntry(bent(0.1, 0.1))).toBe("(0,12)*{\\afcr 1{16}}");
    });

    it("joins offset stub ends with a jump even when the edge is drawn straight", () => {
        expect(edgeEntry(bent(0, 0, { dx: 1 }))).toBe("(2,12)*{\\afjr 4{16}}");
    });

    it("adds nothing when the stubs already meet", () => {
        const graph = build([
            { type: "addAtom", id: "a", atomType: "upwardTriangle", x: 0, y: 0 },
            { type: "addAtom", id: "b", atomType: "downwardTriangle", x: 0, y: -100 },
            { type: "addEdge", id: "e", from: { atom: "a", port: "top" }, to: { atom: "b", port: "bottom" } },
        ]);
        expect(entries(graph)).toEqual(["(0,0)*{\\afwu {}{}}", "(0,8)*{\\afwd {}{}}"]);
    });

    it("never gives an edge macro label arguments", () => {
        const labelled = bent(0.5, -0.5, { dx: 1, props: { leftText: "a", rightText: "b" } });
        expect(edgeEntry(labelled)).toBe("(2,12)*{\\afjr 4{16}}");
        expect(edgeEntry(bent(0, 0, { props: { leftText: "a", rightText: "b" } }))).toBe("(0,12)*{\\afv {16}}");
    });

    it("keeps the atoms' stubs where a jump or curl attaches, labelled once at the lower end", () => {
        const labelled = bent(-0.5, -0.5, { props: { leftText: "a", rightText: "b" } });
        expect(entries(labelled)).toEqual([
            "(0,0)*{\\afwu ab}",
            "(0,24)*{\\afwd {}{}}",
            "(0,12)*{\\afcl 6{16}}",
        ]);
    });

    it("prints an edge's labels once, at its lower end, whichever way it was drawn", () => {
        const graph = build([
            { type: "addAtom", id: "a", atomType: "upwardTriangle", x: 0, y: 0 },
            { type: "addAtom", id: "b", atomType: "downwardTriangle", x: 0, y: -100 },
            { type: "addEdge", id: "e", from: { atom: "b", port: "bottom" }, to: { atom: "a", port: "top" } },
            { type: "setEdgeProps", id: "e", props: { leftText: "a", rightText: "b" } },
        ]);
        expect(entries(graph)).toEqual(["(0,0)*{\\afwu ab}", "(0,8)*{\\afwd {}{}}"]);
    });

    it("labels an edge whose stubs are level at the lower atom", () => {
        // An interaction's right leg joined to a cut's left leg one square up.
        const graph = build([
            { type: "addAtom", id: "a", atomType: "upwardCurvedLine", x: 0, y: 0 },
            { type: "addAtom", id: "b", atomType: "downwardCurvedLine", x: 100, y: -100 },
            { type: "addEdge", id: "e", from: { atom: "b", port: "left" }, to: { atom: "a", port: "right" } },
            { type: "setEdgeProps", id: "e", props: { leftText: "a", rightText: "b" } },
        ]);
        const { lines } = toExportModel(graph);
        expect(lines[0].ends[0].y).toBe(lines[0].ends[1].y);
        expect(lines[0].labelledEnd).toEqual({ svgId: "a", type: "right" });
    });

    it("labels a fully level edge at the end it was drawn from", () => {
        const graph = build([
            { type: "addAtom", id: "a", atomType: "upwardCurvedLine", x: 0, y: 0 },
            { type: "addAtom", id: "b", atomType: "upwardCurvedLine", x: 100, y: 0 },
            { type: "addEdge", id: "e", from: { atom: "b", port: "left" }, to: { atom: "a", port: "right" } },
        ]);
        expect(toExportModel(graph).lines[0].labelledEnd).toEqual({ svgId: "b", type: "left" });
    });
});

describe("long (X) couplings", () => {
    it("places an X coupling off its triangle, towards its legs, so the triangle lands on the atom", () => {
        const up = build([
            atomAt("u", "upwardTriangle", 0, 0), atomAt("t", "circleFilled", 0, -100),
            atomAt("l", "circleFilled", -100, 200), atomAt("r", "circleFilled", 100, 200),
            ...edgeOf("top", "u", "top", "t", "bottom"), ...edgeOf("bl", "u", "bottomLeft", "l", "top"), ...edgeOf("br", "u", "bottomRight", "r", "top"),
        ]);
        expect(toExportModel(up).SVGs[0]).toMatchObject({ gridCoordinates: { x: 0, y: -2.0675 }, widen: { long: true } });

        const down = build([
            atomAt("d", "downwardTriangle", 100, 0), atomAt("b", "circleFilled", 100, 100),
            atomAt("l", "circleFilled", 0, -200), atomAt("r", "circleFilled", 200, -200),
            ...edgeOf("bot", "d", "bottom", "b", "top"), ...edgeOf("tl", "d", "topLeft", "l", "bottom"), ...edgeOf("tr", "d", "topRight", "r", "bottom"),
        ]);
        expect(toExportModel(down).SVGs[0]).toMatchObject({ gridCoordinates: { x: 4, y: 2.0675 }, widen: { long: true } });
    });
});

describe("crossings", () => {
    // Two upward triangles side by side whose top ports cross over to the
    // bottom ports of two downward triangles two squares up: stub ends (0,4)
    // and (4,4) below, (0,12) and (4,12) above. "x1" rises to the right, "x2"
    // falls to the right.
    const crossing = ({ x1 = {}, x2 = {}, bend = 0 } = {}) => build([
        { type: "addAtom", id: "a1", atomType: "upwardTriangle", x: 0, y: 0 },
        { type: "addAtom", id: "a2", atomType: "upwardTriangle", x: 100, y: 0 },
        { type: "addAtom", id: "b1", atomType: "downwardTriangle", x: 0, y: -200 },
        { type: "addAtom", id: "b2", atomType: "downwardTriangle", x: 100, y: -200 },
        { type: "addEdge", id: "x1", from: { atom: "a1", port: "top" }, to: { atom: "b2", port: "bottom" } },
        { type: "addEdge", id: "x2", from: { atom: "a2", port: "top" }, to: { atom: "b1", port: "bottom" } },
        { type: "setEdgeProps", id: "x1", props: x1 },
        { type: "setEdgeProps", id: "x2", props: x2 },
        ...["x1", "x2"].flatMap(id => [
            { type: "setEdgeHandle", id, which: "h1", value: { t: 0.3, n: bend } },
            { type: "setEdgeHandle", id, which: "h2", value: { t: 0.7, n: -bend } },
        ]),
    ]);
    const edgeEntries = (graph) => {
        const { SVGs, lines } = toExportModel(graph);
        return latexEntries(SVGs, lines).filter(entry => entry.kind === "edge").map(entry => [entry.shapeType, entry.latex]);
    };

    it("exports two straight edges that cross as one \\afcx", () => {
        expect(edgeEntries(crossing())).toEqual([["edge-crossing", "(2,8)*{\\afcx 48}"]]);
    });

    it("exports two bent edges that cross as \\afex (\\afjl and \\afjr overlaid)", () => {
        expect(edgeEntries(crossing({ bend: 0.3 }))).toEqual([["edge-crossing", "(2,8)*{\\afex 48}"]]);
    });

    it("colours the falling strand first", () => {
        expect(edgeEntries(crossing({ x1: { color: "red" } }))).toEqual([["edge-crossing", "(2,8)*{\\afcxc 48{Black}{Red}}"]]);
        expect(edgeEntries(crossing({ x2: { color: "green" }, bend: 0.3 }))).toEqual([["edge-crossing", "(2,8)*{\\afexc 48{Green}{Black}}"]]);
    });

    it("uses \\afCx when both straight edges are double", () => {
        const both = { style: "double" };
        expect(edgeEntries(crossing({ x1: both, x2: both }))).toEqual([["edge-crossing", "(2,8)*{\\afCx 48}"]]);
    });

    it("keeps two jumps when no single macro fits", () => {
        const both = { style: "double" };
        expect(edgeEntries(crossing({ x1: both, x2: both, bend: 0.3 }))).toEqual([
            ["edge-jump", "(2,8)*{\\afJr 48}"],
            ["edge-jump", "(2,8)*{\\afJl 48}"],
        ]);
        expect(edgeEntries(crossing({ x1: both }))).toEqual([
            ["edge-jump", "(2,8)*{\\afJr 48}"],
            ["edge-jump", "(2,8)*{\\afjl 48}"],
        ]);
    });
});

describe("frames and labels", () => {
    const entriesOf = (graph) => {
        const model = toExportModel(graph);
        return latexEntries(model.SVGs, model.lines, model).map(entry => [entry.kind, entry.latex]);
    };

    it("exports a frame as \\affr {width}{height} at its centre, before the atoms", () => {
        // Two squares wide and one and a half tall, centred one square right
        // and a quarter square up: 8 × 12 units at (4, 2).
        const graph = build([
            { type: "addAtom", id: "a", atomType: "circleFilled", x: 0, y: 0 },
            { type: "addFrame", id: "f", x1: 0, y1: -100, x2: 200, y2: 50 },
        ]);
        expect(entriesOf(graph)).toEqual([["frame", "(4,2)*{\\affr 8{12}}"], ["atom", "(0,0)*{\\afd}"]]);
    });

    it("exports a shaded frame as \\affrb", () => {
        const graph = build([{ type: "addFrame", id: "f", x1: -125, y1: -25, x2: 125, y2: 25, background: true }]);
        expect(entriesOf(graph)).toEqual([["frame", "(0,0)*{\\affrb {10}4}"]]);
    });

    it("exports labels last, on the side chosen, and skips labels with no text", () => {
        const graph = build([
            { type: "addAtom", id: "a", atomType: "circleFilled", x: 0, y: 0 },
            { type: "addLabel", id: "l", x: 25, y: -75, text: "\\bar\\beta" },
            { type: "addLabel", id: "r", x: -50, y: 25, text: "\\gamma", side: "right" },
            { type: "addLabel", id: "blank", x: 0, y: 0, text: "  " },
        ]);
        expect(entriesOf(graph)).toEqual([
            ["atom", "(0,0)*{\\afd}"],
            ["label", "(1,6)*{\\afll{\\bar\\beta}}"],
            ["label", "(-2,-2)*{\\aflr{\\gamma}}"],
        ]);
    });

    it("exports expansions before atoms and normalises origin when requested", () => {
        const graph = build([
            { type: "addAtom", id: "a", atomType: "circleFilled", x: 200, y: -200 },
            { type: "addExpansion", id: "ex", x1: 100, y1: -200, x2: 300, y2: -100, apexX: 250, direction: "down" },
        ]);
        expect(entriesOf(graph)).toEqual([
            ["expansion", "(8,12)*{\\afexpd 482}"],
            ["atom", "(8,16)*{\\afd}"],
        ]);

        const normalized = toExportModel(graph, { normalizeOrigin: true });
        expect(latexEntries(normalized.SVGs, normalized.lines, normalized).map(e => e.latex)).toEqual([
            "(4,4)*{\\afexpd 482}",
            "(4,8)*{\\afd}",
        ]);
    });

    it("suppresses stub labels when explicit vertical labelPosition is set", () => {
        const graph = build([
            { type: "addAtom", id: "a", atomType: "upwardTriangle", x: 0, y: 0 },
            { type: "addAtom", id: "b", atomType: "downwardTriangle", x: 0, y: -300 },
            { type: "addEdge", id: "e", from: { atom: "a", port: "top" }, to: { atom: "b", port: "bottom" } },
            { type: "setEdgeProps", id: "e", props: { leftText: "a", rightText: "b", labelPosition: "top" } },
        ]);
        const model = toExportModel(graph);
        expect(latexEntries(model.SVGs, model.lines, model).map(e => e.latex)).toEqual([
            "(0,0)*{\\afwu {}{}}",
            "(0,24)*{\\afwd {}{}}",
            "(0,12)*{\\afvd {16}ab}",
        ]);
    });
});
