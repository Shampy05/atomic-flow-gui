import { exportToLatex, latexEntries } from "./latexExportLogic";

const atom = (id, shapeType, x, y) => ({ id, shapeType, gridCoordinates: { x, y }, lines: [] });

describe("exportToLatex", () => {
    it("writes exactly one backslash before macros from the mapping table", () => {
        const latex = exportToLatex(
            [atom("a", "downwardTriangle", -2, 1), atom("b", "circleFilled", 2, 2), atom("c", "upwardCurvedLine", 0, 0)],
            []
        );
        expect(latex).toBe("\\af{\n(-2,1)*{\\afadn};\n(2,2)*{\\afd};\n(0,0)*{\\afiun}}");
        expect(latex).not.toMatch(/\\\\/);
    });

    it("writes exactly one backslash before coloured variants", () => {
        const up = atom("up", "upwardTriangle", 1, -1);
        const line = {
            id: "l1",
            start: { x: 0, y: 0 },
            end: { x: 10, y: 10 },
            startNode: { svgId: "other", type: "bottom" },
            endNode: { svgId: "up", type: "top" },
            color: "red",
            leftText: "a",
            rightText: "",
            type: "single",
            curvature: "curved",
        };
        const latex = exportToLatex([up], [line]);
        expect(latex).not.toMatch(/\\\\/);
        expect(latex).toMatch(/\(1,-1\)\*\{\\af[a-z]+/);
    });

    it("gives the index the same entries the export joins", () => {
        const svgs = [atom("a", "downwardTriangleFilled", 0, 1), atom("b", "upwardTriangleFilled", 1, 0)];
        const entries = latexEntries(svgs, []).map(entry => entry.latex);
        expect(exportToLatex(svgs, [])).toBe(`\\af{\n${entries.join(";\n")}}`);
        expect(entries).toEqual(["(0,1)*{\\afadsn}", "(1,0)*{\\afwusn}"]);
    });

    it("supports \\aftrim / \\afraise / \\aflower wrappers", () => {
        const svgs = [atom("a", "upwardTriangle", 0, 0)];
        expect(exportToLatex(svgs, [], {}, { wrapper: "trim" })).toBe("\\aftrim{\\af{\n(0,0)*{\\afwun}}}");
        expect(exportToLatex(svgs, [], {}, { wrapper: "raise" })).toBe("\\afraise{\\af{\n(0,0)*{\\afwun}}}");
    });
});
