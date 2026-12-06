/**
 * Export checks against the Virginia Lake manual (section 6, "Atomic flows"):
 * macro names, argument order and argument counts.
 */
import { toExportModel } from "./toExportModel";
import { graphReducer } from "./reducer";
import { emptyGraph } from "./model";
import { exportToLatex, latexEntries, exportRequirements } from "../latexExportLogic";

/**
 * Builds a sheet and returns each atom's LaTeX entry by atom id.
 *
 * @param {Array} atoms - [id, type, x, y]
 * @param {Array} edges - [id, fromAtom, fromPort, toAtom, toPort, props?]
 */
const exportOf = (atoms, edges = []) => {
    let graph = emptyGraph();
    atoms.forEach(([id, atomType, x, y]) => { graph = graphReducer(graph, { type: "addAtom", id, atomType, x, y }); });
    edges.forEach(([id, a, pa, b, pb, props]) => {
        graph = graphReducer(graph, { type: "addEdge", id, from: { atom: a, port: pa }, to: { atom: b, port: pb } });
        if (props) graph = graphReducer(graph, { type: "setEdgeProps", id, props });
    });
    const { SVGs, lines } = toExportModel(graph);
    const byId = {};
    latexEntries(SVGs, lines).forEach(entry => { byId[entry.id] = entry.latex.replace(/^\([^)]*\)\*\{|\}$/g, ""); });
    return byId;
};

/**
 * An upward triangle "u" at the origin with a dot on each of three ports, the
 * dots one square away, so the legs widen to reach them (x, ratio 2:1). The
 * leg dots sit level with "u", their stubs above its legs, so "u" is the
 * lower end of every edge and prints all their labels.
 */
const coupling = (props = {}) => exportOf(
    [["u", "upwardTriangle", 0, 0], ["t", "circleFilled", 0, -100], ["l", "circleFilled", -100, 0], ["r", "circleFilled", 100, 0]],
    [
        ["top", "u", "top", "t", "bottom", props.top],
        ["bl", "u", "bottomLeft", "l", "top", props.bl],
        ["br", "u", "bottomRight", "r", "top", props.br],
    ]
);

describe("Virginia Lake conformance", () => {
    it("an upward triangle with three edges is a coupling, \\afcu", () => {
        // Joined leg to leg with a downward triangle below, the legs meet at
        // the standard width, so neither is widened.
        const out = exportOf(
            [["u", "upwardTriangle", 0, 0], ["t", "circleFilled", 0, -100], ["d", "downwardTriangle", 0, 100]],
            [["top", "u", "top", "t", "bottom"], ["l", "u", "bottomLeft", "d", "topLeft"], ["r", "u", "bottomRight", "d", "topRight"]]
        );
        expect(out.u).toBe("\\afcu {}{}{}{}{}{}");
        expect(out.d).toBe("\\afcdn {}{}{}{}");
        expect(out.l).toBeUndefined();
        expect(coupling().u).toBe("\\afcux {}{}{}{}{}{}21");
    });

    it("reads the port on this atom, not on the edge's far end", () => {
        // The bottom-left edge ends on a dot's top port; it must still count as bottom-left.
        const out = exportOf(
            [["u", "upwardTriangle", 0, 0], ["l", "circleFilled", -100, 100], ["r", "circleFilled", 100, 100]],
            [["bl", "u", "bottomLeft", "l", "top"], ["br", "u", "bottomRight", "r", "top"]]
        );
        expect(out.u).toBe("\\afcunx {}{}{}{}21");
    });

    it("capitalises the edge letter for double edges: \\afWu, \\afDd, \\afCu", () => {
        const out = exportOf(
            [["u", "upwardTriangle", 0, 0], ["d", "circleFilled", 0, -200]],
            [["e", "u", "top", "d", "bottom", { style: "double" }]]
        );
        expect(out.u).toBe("\\afWu {}{}");
        expect(out.d).toBe("\\afDd {}{}");
        const all = { style: "double" };
        expect(coupling({ top: all, bl: all, br: all }).u).toBe("\\afCux {}{}{}{}{}{}21");
    });

    it("uses the single macro when only some of its edges are double", () => {
        expect(coupling({ top: { style: "double" } }).u).toBe("\\afcux {}{}{}{}{}{}21");
    });

    it("names filled atoms with s before n: \\afwusn, \\afadsn, \\afcusn, \\afcdsn", () => {
        const naked = exportOf([["u", "upwardTriangleFilled", 0, 0], ["d", "downwardTriangleFilled", 300, 0]]);
        expect(naked.u).toBe("\\afwusn");
        expect(naked.d).toBe("\\afadsn");

        const up = exportOf(
            [["u", "upwardTriangleFilled", 0, 0], ["l", "circleFilled", -100, 100], ["r", "circleFilled", 100, 100]],
            [["bl", "u", "bottomLeft", "l", "top"], ["br", "u", "bottomRight", "r", "top"]]
        );
        expect(up.u).toBe("\\afcusnx {}{}{}{}21");

        const down = exportOf(
            [["d", "downwardTriangleFilled", 0, 0], ["l", "circleFilled", -100, -100], ["r", "circleFilled", 100, -100]],
            [["tl", "d", "topLeft", "l", "bottom"], ["tr", "d", "topRight", "r", "bottom"]]
        );
        expect(down.d).toBe("\\afcdsnx {}{}{}{}21");
    });

    it("a dot with two edges above and one below is \\afcdd", () => {
        const out = exportOf(
            [["c", "circleFilled", 0, 0], ["l", "circleFilled", -100, -100], ["r", "circleFilled", 100, -100], ["b", "circleFilled", 0, 100]],
            [["tl", "c", "topLeft", "l", "bottom"], ["tr", "c", "topRight", "r", "bottom"], ["bo", "c", "bottom", "b", "top"]]
        );
        expect(out.c).toBe("\\afcddx {}{}{}{}{}{}21");
    });

    it("orders labels by port (left edge, right edge, stem), not by drawing order", () => {
        // Drawn top first, but \afcu abcdef wants lower-left a|b, lower-right c|d, top e|f.
        const out = coupling({
            top: { leftText: "e", rightText: "f" },
            bl: { leftText: "a", rightText: "b" },
            br: { leftText: "c", rightText: "d" },
        });
        expect(out.u).toBe("\\afcux abcdef21");
    });

    it("gives the coloured macro one colour per edge, in port order, after the width ratio", () => {
        expect(coupling({ bl: { color: "red" } }).u).toBe("\\afcuxc {}{}{}{}{}{}21{Red}{Black}{Black}");
        expect(coupling({ top: { color: "green" }, br: { color: "yellow" } }).u)
            .toBe("\\afcuxc {}{}{}{}{}{}21{Black}{Yellow}{Green}");
    });

    it("leaves edges the macro doesn't draw out of its arguments", () => {
        // A top edge and a bottom-middle edge: \afwu draws only the top edge.
        const out = exportOf(
            [["u", "upwardTriangle", 0, 0], ["t", "circleFilled", 0, -200], ["b", "circleFilled", 0, 200]],
            [["top", "u", "top", "t", "bottom", { leftText: "a", rightText: "b" }], ["mid", "u", "bottomMiddle", "b", "top", { color: "red" }]]
        );
        expect(out.u).toBe("\\afwu ab");
    });

    it("labels an interaction's left edge before its right edge", () => {
        // \\afid is a cap with its legs going down; the dots beside it are the
        // upper ends of both edges, so the cap prints the labels.
        const out = exportOf(
            [["i", "downwardCurvedLine", 0, 0], ["l", "circleFilled", -100, 0], ["r", "circleFilled", 100, 0]],
            [["re", "i", "right", "r", "top", { leftText: "c", rightText: "d" }], ["le", "i", "left", "l", "top", { leftText: "a", rightText: "b" }]]
        );
        expect(out.i).toBe("\\afidx abcd21");
    });

    it("braces labels longer than one letter, as the manual writes {\\bar a}", () => {
        const out = exportOf(
            [["i", "downwardCurvedLine", 0, 0], ["l", "circleFilled", -100, 0], ["r", "circleFilled", 100, 0]],
            [["le", "i", "left", "l", "top", { leftText: "a" }], ["re", "i", "right", "r", "top", { rightText: " \\bar a " }]]
        );
        expect(out.i).toBe("\\afidx a{}{}{\\bar a}21");
    });

    it("prints each edge's labels once, on the lower atom's stub", () => {
        // The legs' dots are below the coupling, so they carry the leg labels.
        const out = coupling({ bl: { leftText: "a", rightText: "b" }, top: { leftText: "e", rightText: "f" } });
        expect(exportOf(
            [["u", "upwardTriangle", 0, 0], ["t", "circleFilled", 0, -100], ["l", "circleFilled", -100, 100]],
            [["top", "u", "top", "t", "bottom", { leftText: "e", rightText: "f" }], ["bl", "u", "bottomLeft", "l", "top", { leftText: "a", rightText: "b" }]]
        )).toMatchObject({ l: "\\afdu ab", t: "\\afdd {}{}" });
        expect(out.u).toBe("\\afcux ab{}{}ef21");
    });
});

describe("widened atoms (x and X)", () => {
    /** An upward coupling at the origin with a dot under each leg and one above. */
    const legsTo = (lx, rx, y, props) => exportOf(
        [["u", "upwardTriangle", 0, 0], ["t", "circleFilled", 0, -100], ["l", "circleFilled", lx, y], ["r", "circleFilled", rx, y]],
        [["top", "u", "top", "t", "bottom"], ["bl", "u", "bottomLeft", "l", "top", props], ["br", "u", "bottomRight", "r", "top", props]]
    );

    it("widens the legs by m/n so they reach the dots, and the stubs then meet", () => {
        const out = legsTo(-200, 200, 100);
        expect(out.u).toBe("\\afcux {}{}{}{}{}{}41");
        expect(out.bl).toBeUndefined();
        expect(out.br).toBeUndefined();
    });

    it("lengthens a coupling's legs (X) when its dots are two rows away, and bridges the rest with \\afv", () => {
        const out = legsTo(-100, 100, 200);
        expect(out.u).toBe("\\afcuX {}{}{}{}{}{}21");
        expect(out.bl).toBe("\\afv 4");
        expect(out.br).toBe("\\afv 4");
    });

    it("lengthens without widening (ratio 11) when the legs already line up", () => {
        const out = exportOf(
            [["u", "upwardTriangle", 0, 0], ["d", "downwardTriangle", 0, 200]],
            [["l", "u", "bottomLeft", "d", "topLeft"], ["r", "u", "bottomRight", "d", "topRight"]]
        );
        expect(out.u).toBe("\\afcunX {}{}{}{}11");
        expect(out.d).toBe("\\afcdnX {}{}{}{}11");
        expect(out.l).toBeUndefined();
    });

    it("keeps interactions short (there is no \\afiuX) and widens them with x", () => {
        const out = exportOf(
            [["i", "upwardCurvedLine", 0, 0], ["l", "circleFilled", -100, -200], ["r", "circleFilled", 100, -200]],
            [["le", "i", "left", "l", "bottom"], ["re", "i", "right", "r", "bottom"]]
        );
        expect(out.i).toBe("\\afiux {}{}{}{}21");
        expect(out.le).toBe("\\afv 8");
    });

    it("puts the ratio after the labels and before the colours, and capitalises double edges", () => {
        expect(legsTo(-100, 100, 0, { leftText: "a", rightText: "b", color: "red" }).u)
            .toBe("\\afcuxc abab{}{}21{Red}{Red}{Black}");
        expect(exportOf(
            [["u", "upwardTriangle", 0, 0], ["l", "circleFilled", -100, 100], ["r", "circleFilled", 100, 100]],
            [["bl", "u", "bottomLeft", "l", "top", { style: "double" }], ["br", "u", "bottomRight", "r", "top", { style: "double" }]]
        ).u).toBe("\\afCunx {}{}{}{}21");
    });

    it("widens solid and dot couplings too", () => {
        const solid = exportOf(
            [["u", "upwardTriangleFilled", 0, 0], ["t", "circleFilled", 0, -100], ["l", "circleFilled", -100, 200], ["r", "circleFilled", 100, 200]],
            [["top", "u", "top", "t", "bottom"], ["bl", "u", "bottomLeft", "l", "top"], ["br", "u", "bottomRight", "r", "top"]]
        );
        expect(solid.u).toBe("\\afcusX {}{}{}{}{}{}21");
        const dot = exportOf(
            [["c", "circleFilled", 0, 0], ["l", "circleFilled", -300, 100], ["r", "circleFilled", 300, 100]],
            [["bl", "c", "bottomLeft", "l", "top"], ["br", "c", "bottomRight", "r", "top"]]
        );
        expect(dot.c).toBe("\\afcudnx {}{}{}{}61");
    });
});

describe("open ends and dotted arcs", () => {
    // \af units to world: 4 across and 8 up per 100-unit square, y down.
    const at = (x, y) => ({ x: x * 25, y: -y * 12.5 });

    /**
     * A traced flow: an \afcud and an \afcdd joined leg to leg, their free
     * stems and legs ending in open ends, a free line on the left, and two
     * dotted arcs closing the loop. Placed as drawn on the sheet, with the
     * dots on grid points: the same figure as
     *   (10,12)*{\afcud..}; (6,4)*{\afcdd..}; (4,12)*{\afv8}; (12,4)*{\afv8};
     *   (0,8)*{\afv{16}}; ...; (0,16);(4,16),{\ellipse_{.}}; (12,0);(0,0),{\ellipse_{.}}
     * moved 2 across and 4 up.
     */
    it("exports a traced flow: stems to open ends, free lines, and \\ellipse arcs", () => {
        const atoms = {
            u: ["circleFilled", 12, 16], d: ["circleFilled", 8, 8],
            uTop: ["openEnd", 12, 20], uLeg: ["openEnd", 14, 4],
            dBottom: ["openEnd", 8, 4], dLeg: ["openEnd", 6, 20],
            lineTop: ["openEnd", 2, 20], lineBottom: ["openEnd", 2, 4],
        };
        const edges = [
            ["join", "u", "bottomLeft", "d", "topRight"],
            ["uStem", "u", "top", "uTop", "bottom"],
            ["uLegLine", "u", "bottomRight", "uLeg", "top"],
            ["dStem", "d", "bottom", "dBottom", "top"],
            ["dLegLine", "d", "topLeft", "dLeg", "bottom"],
            ["free", "lineTop", "bottom", "lineBottom", "top"],
            ["arcTop", "lineTop", "top", "dLeg", "top", "dotted"],
            ["arcBottom", "uLeg", "bottom", "lineBottom", "bottom", "dotted"],
        ];
        const labels = [["1", 2, "left"], ["2", 6, "right"], ["3", 10, "left"], ["4", 14, "right"]];

        let graph = emptyGraph();
        Object.entries(atoms).forEach(([id, [atomType, x, y]]) => {
            graph = graphReducer(graph, { type: "addAtom", id, atomType, ...at(x, y) });
        });
        edges.forEach(([id, a, pa, b, pb, style]) => {
            graph = graphReducer(graph, { type: "addEdge", id, from: { atom: a, port: pa }, to: { atom: b, port: pb } });
            if (style) graph = graphReducer(graph, { type: "setEdgeProps", id, props: { style } });
        });
        labels.forEach(([text, x, side]) => {
            graph = graphReducer(graph, { type: "addLabel", id: `l${text}`, ...at(x, 12), text, side });
        });

        const { SVGs, lines, frames, labels: marks } = toExportModel(graph);
        expect(exportToLatex(SVGs, lines, { frames, labels: marks })).toBe([
            "\\af{",
            "(12,16)*{\\afcud {}{}{}{}{}{}};",
            "(8,8)*{\\afcdd {}{}{}{}{}{}};",
            "(14,8)*{\\afv 8};",
            "(6,16)*{\\afv 8};",
            "(2,12)*{\\afv {16}};",
            "(2,20);(6,20),{\\ellipse_{.}};",
            "(14,4);(2,4),{\\ellipse_{.}};",
            "(2,12)*{\\afll{1}};",
            "(6,12)*{\\aflr{2}};",
            "(10,12)*{\\afll{3}};",
            "(14,12)*{\\aflr{4}}}",
        ].join("\n"));
    });

    it("prints an edge's labels on its atom end, never on an open end", () => {
        let graph = emptyGraph();
        graph = graphReducer(graph, { type: "addAtom", id: "u", atomType: "upwardTriangle", x: 0, y: 0 });
        graph = graphReducer(graph, { type: "addAtom", id: "o", atomType: "openEnd", x: 0, y: 150 });
        graph = graphReducer(graph, { type: "addEdge", id: "e", from: { atom: "u", port: "bottomMiddle" }, to: { atom: "o", port: "top" } });
        graph = graphReducer(graph, { type: "setEdgeProps", id: "e", props: { leftText: "a" } });
        const { lines } = toExportModel(graph);
        expect(lines[0].labelledEnd.svgId).toBe("u");
    });
});

describe("labelled vertical segments, extended colours, wrappers and Section 6 marks", () => {
    const at = (x, y) => ({ x: x * 25, y: -y * 12.5 });

    it("exports labelled free vertical wires as \\afvd / \\afvu / \\afVd / \\afVu (manual pp. 28, 30-31)", () => {
        let graph = emptyGraph();
        graph = graphReducer(graph, { type: "addAtom", id: "t", atomType: "openEnd", ...at(0, 12) });
        graph = graphReducer(graph, { type: "addAtom", id: "b", atomType: "openEnd", ...at(0, 0) });
        graph = graphReducer(graph, { type: "addEdge", id: "e", from: { atom: "t", port: "bottom" }, to: { atom: "b", port: "top" } });
        graph = graphReducer(graph, { type: "setEdgeProps", id: "e", props: { leftText: "a", rightText: "{\\bar a}" } });

        let model = toExportModel(graph);
        expect(latexEntries(model.SVGs, model.lines, model).map(e => e.latex)).toEqual([
            "(0,6)*{\\afvd {12}a{\\bar a}}",
        ]);

        graph = graphReducer(graph, {
            type: "setEdgeProps",
            id: "e",
            props: { style: "double", color: "blue", labelPosition: "bottom" },
        });
        model = toExportModel(graph);
        expect(latexEntries(model.SVGs, model.lines, model).map(e => e.latex)).toEqual([
            "(0,6)*{\\afVuc {12}a{\\bar a}{Blue}}",
        ]);
    });

    it("supports Blue, white masking, and dvips colours with exact casing (manual pp. 21, 31-33)", () => {
        const out = exportOf(
            [["i", "downwardCurvedLine", 0, 0], ["l", "circleFilled", -100, 0], ["r", "circleFilled", 100, 0]],
            [
                ["le", "i", "left", "l", "top", { color: "white" }],
                ["re", "i", "right", "r", "top", { color: "Periwinkle" }],
            ]
        );
        expect(out.i).toBe("\\afidxc {}{}{}{}21{white}{Periwinkle}");

        const rgb = exportOf(
            [["u", "upwardTriangle", 0, 0], ["t", "circleFilled", 0, -100], ["l", "circleFilled", -100, 0], ["r", "circleFilled", 100, 0]],
            [
                ["bl", "u", "bottomLeft", "l", "top", { color: "red" }],
                ["br", "u", "bottomRight", "r", "top", { color: "green" }],
                ["top", "u", "top", "t", "bottom", { color: "blue" }],
            ]
        );
        expect(rgb.u).toBe("\\afcuxc {}{}{}{}{}{}21{Red}{Green}{Blue}");
    });

    it("exports \\afbd, \\afbu, \\afvdj, and \\afexpu / \\afexpd (manual pp. 28, 30)", () => {
        let graph = emptyGraph();
        graph = graphReducer(graph, { type: "addAtom", id: "bu", atomType: "barUp", ...at(0, 8) });
        graph = graphReducer(graph, { type: "addAtom", id: "bd", atomType: "barDown", ...at(0, 0) });
        graph = graphReducer(graph, { type: "addAtom", id: "dots", atomType: "verticalEllipsis", ...at(4, 4) });
        graph = graphReducer(graph, { type: "addEdge", id: "w", from: { atom: "bu", port: "bottom" }, to: { atom: "bd", port: "top" } });
        graph = graphReducer(graph, { type: "setEdgeProps", id: "w", props: { leftText: "a" } });
        graph = graphReducer(graph, { type: "addExpansion", id: "eu", x1: 0, y1: -50, x2: 250, y2: 0, apexX: 175, direction: "up" });
        graph = graphReducer(graph, { type: "addExpansion", id: "ed", x1: 0, y1: -25, x2: 400, y2: 0, apexX: 325, direction: "down" });

        const model = toExportModel(graph);
        const tex = exportToLatex(model.SVGs, model.lines, model);
        expect(tex).toContain("\\afexpu 542");
        expect(tex).toContain("\\afexpd 825");
        expect(tex).toContain("(0,8)*{\\afbu}");
        expect(tex).toContain("(0,0)*{\\afbd}");
        expect(tex).toContain("(4,4)*{\\afvdj}");
        expect(tex).toContain("(0,4)*{\\afvd 8a{}}");
    });

    it("applies wrappers, \\afunit scaling, origin normalisation, and arc requirement hints", () => {
        let graph = emptyGraph();
        graph = graphReducer(graph, { type: "addAtom", id: "o1", atomType: "openEnd", ...at(4, 8) });
        graph = graphReducer(graph, { type: "addAtom", id: "o2", atomType: "openEnd", ...at(8, 8) });
        graph = graphReducer(graph, { type: "addEdge", id: "arc", from: { atom: "o1", port: "top" }, to: { atom: "o2", port: "top" } });
        graph = graphReducer(graph, { type: "setEdgeProps", id: "arc", props: { style: "dotted" } });

        const model = toExportModel(graph, { normalizeOrigin: true });
        const entries = latexEntries(model.SVGs, model.lines, model);
        expect(exportRequirements(entries)).toEqual({ needsArc: true });
        expect(exportToLatex(model.SVGs, model.lines, model, { wrapper: "lower", scale: 0.8 }))
            .toBe("{\\afunit=0.008pt\\afsetparams\n\\aflower{\\af{\n(0,0);(4,0),{\\ellipse_{.}}}}}");
    });

    it("exports crossed interaction-to-contraction flows with \\afex44, \\afv4, \\afvu and \\afvdj on C", () => {
        let graph = emptyGraph();
        graph = graphReducer(graph, { type: "addAtom", id: "A", atomType: "downwardCurvedLine", ...at(2, 20) });
        graph = graphReducer(graph, { type: "addAtom", id: "B", atomType: "downwardCurvedLine", ...at(10, 20) });
        graph = graphReducer(graph, { type: "addAtom", id: "C", atomType: "downwardTriangle", ...at(10, 8) });
        graph = graphReducer(graph, { type: "addAtom", id: "dots", atomType: "verticalEllipsis", ...at(10, 4) });
        graph = graphReducer(graph, { type: "addAtom", id: "oLeft", atomType: "openEnd", ...at(0, 0) });
        graph = graphReducer(graph, { type: "addAtom", id: "oCross", atomType: "openEnd", ...at(4, 12) });
        graph = graphReducer(graph, { type: "addAtom", id: "oMid", atomType: "openEnd", ...at(4, 0) });

        // Edges: A.left -> oLeft, A.right -> C.topLeft, B.left -> oCross -> oMid, B.right -> C.topRight, C.bottom -> dots.top
        graph = graphReducer(graph, { type: "addEdge", id: "eLeft", from: { atom: "A", port: "left" }, to: { atom: "oLeft", port: "top" } });
        graph = graphReducer(graph, { type: "setEdgeProps", id: "eLeft", props: { leftText: "a", labelPosition: "bottom" } });
        graph = graphReducer(graph, { type: "addEdge", id: "eRise", from: { atom: "A", port: "right" }, to: { atom: "C", port: "topLeft" } });
        graph = graphReducer(graph, { type: "addEdge", id: "eFall", from: { atom: "B", port: "left" }, to: { atom: "oCross", port: "top" } });
        graph = graphReducer(graph, { type: "addEdge", id: "eMid", from: { atom: "oCross", port: "bottom" }, to: { atom: "oMid", port: "top" } });
        graph = graphReducer(graph, { type: "setEdgeProps", id: "eMid", props: { rightText: "a", labelPosition: "bottom" } });
        graph = graphReducer(graph, { type: "addEdge", id: "eRight", from: { atom: "B", port: "right" }, to: { atom: "C", port: "topRight" } });
        graph = graphReducer(graph, { type: "addEdge", id: "eBot", from: { atom: "C", port: "bottom" }, to: { atom: "dots", port: "top" } });
        graph = graphReducer(graph, { type: "setEdgeProps", id: "eBot", props: { rightText: "\\bar a" } });

        // Bent crossing handles -> \afex 44 instead of \afcx 44.
        graph = graphReducer(graph, { type: "setEdgeHandle", id: "eRise", which: "h1", value: { t: 0.3, n: 0.3 } });
        graph = graphReducer(graph, { type: "setEdgeHandle", id: "eRise", which: "h2", value: { t: 0.7, n: -0.3 } });
        graph = graphReducer(graph, { type: "setEdgeHandle", id: "eFall", which: "h1", value: { t: 0.3, n: 0.3 } });
        graph = graphReducer(graph, { type: "setEdgeHandle", id: "eFall", which: "h2", value: { t: 0.7, n: -0.3 } });

        const model = toExportModel(graph);
        const tex = exportToLatex(model.SVGs, model.lines, model);
        expect(tex).toContain("(10,8)*{\\afcd {}{}{}{}{}{\\bar a}}");
        expect(tex).toContain("(10,4)*{\\afvdj}");
        expect(tex).toContain("(6,14)*{\\afex 44}");
        expect(tex).toContain("(12,14)*{\\afv 4}");
        expect(tex).toContain("(4,6)*{\\afvu {12}{}a}");
        expect(tex).toContain("(0,8)*{\\afvu {16}a{}}");
    });
});
