/**
 * Export checks against the Virginia Lake manual (section 6, "Atomic flows"):
 * macro names, argument order and argument counts.
 */
import { toExportModel } from "./toExportModel";
import { graphReducer } from "./reducer";
import { emptyGraph } from "./model";
import { latexEntries } from "../latexExportLogic";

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
