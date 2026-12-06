import { loadGraph, saveGraph, validateGraph, serializeGraph, parseGraph, STORAGE_KEY } from "./persistence";
import { graphReducer } from "./reducer";
import { emptyGraph } from "./model";
import { DEFAULT_HANDLES, edgeBezier, edgeEndpoints, handleToWorld } from "./geometry";

const memoryStorage = () => {
    const data = {};
    return {
        getItem: (k) => (k in data ? data[k] : null),
        setItem: (k, v) => { data[k] = String(v); },
        removeItem: (k) => { delete data[k]; },
        data,
    };
};

const sample = () => [
    { type: "addAtom", id: "a", atomType: "upwardTriangle", x: 0, y: 0 },
    { type: "addAtom", id: "b", atomType: "circleFilled", x: 0, y: -200 },
    { type: "addEdge", id: "e", from: { atom: "a", port: "top" }, to: { atom: "b", port: "bottom" } },
].reduce(graphReducer, emptyGraph());

describe("persistence", () => {
    it("round-trips a sheet", () => {
        const storage = memoryStorage();
        saveGraph(sample(), storage);
        expect(loadGraph(storage)).toEqual(sample());
    });

    it("loads an empty sheet from a corrupt save", () => {
        const storage = memoryStorage();
        storage.setItem(STORAGE_KEY, "{not json");
        expect(loadGraph(storage)).toEqual(emptyGraph());
        storage.setItem(STORAGE_KEY, JSON.stringify({ version: 99 }));
        expect(loadGraph(storage)).toEqual(emptyGraph());
    });

    it("loads an empty sheet when storage throws", () => {
        const storage = { getItem: () => { throw new Error("blocked"); } };
        expect(loadGraph(storage)).toEqual(emptyGraph());
        expect(() => saveGraph(sample(), { setItem: () => { throw new Error("full"); } })).not.toThrow();
    });

    it("drops atoms of unknown type and edges that lose an end", () => {
        const graph = sample();
        graph.atoms.b.type = "hexagon";
        const clean = validateGraph(JSON.parse(JSON.stringify(graph)));
        expect(clean.order).toEqual({ atoms: ["a"], edges: [], frames: [], expansions: [], labels: [] });
    });

    it("removes the save when the sheet is cleared", () => {
        const storage = memoryStorage();
        saveGraph(sample(), storage);
        saveGraph(emptyGraph(), storage);
        expect(storage.getItem(STORAGE_KEY)).toBeNull();
    });

    it("keeps valid frames and labels and drops broken ones", () => {
        const data = JSON.parse(JSON.stringify(emptyGraph()));
        data.frames = {
            f: { id: "f", x1: 100, y1: 0, x2: 0, y2: 50, background: true },
            flat: { id: "flat", x1: 0, y1: 0, x2: 0, y2: 50 },
            odd: { id: "odd", x1: "0", y1: 0, x2: 10, y2: 50 },
        };
        data.labels = { l: { id: "l", x: 25, y: 25, text: "a", side: "sideways" }, nox: { id: "nox", y: 0, text: "b" } };
        data.order.frames = ["f", "flat", "odd", "missing"];
        data.order.labels = ["l", "nox"];
        const clean = validateGraph(data);
        expect(clean.frames).toEqual({ f: { id: "f", x1: 0, y1: 0, x2: 100, y2: 50, background: true } });
        expect(clean.labels).toEqual({ l: { id: "l", x: 25, y: 25, text: "a", side: "left" } });
        expect(clean.order.frames).toEqual(["f"]);
        expect(clean.order.labels).toEqual(["l"]);
    });

    it("loads saves from before frames and labels", () => {
        const old = { version: 1, atoms: {}, edges: {}, order: { atoms: [], edges: [] } };
        expect(validateGraph(old)).toEqual(emptyGraph());
    });

    it("converts version 1 edge handles from the chord frame", () => {
        const v1 = (h1, h2) => {
            const data = JSON.parse(JSON.stringify(sample()));
            data.version = 1;
            Object.assign(data.edges.e, { h1, h2 });
            const graph = validateGraph(data);
            return { graph, edge: graph.edges.e, b: edgeBezier(graph, graph.edges.e) };
        };
        // A straight edge takes the default handles, following its ports.
        expect(v1({ t: 1 / 3, n: 0 }, { t: 2 / 3, n: 0 }).edge).toMatchObject(DEFAULT_HANDLES);
        // A bent one keeps its curve: same control points as in the chord frame.
        const { graph, b } = v1({ t: 0.3, n: 0.4 }, { t: 0.7, n: 0.4 });
        const { p0, p3 } = edgeEndpoints(graph, graph.edges.e);
        const p1 = handleToWorld({ t: 0.3, n: 0.4 }, p0, p3);
        const p2 = handleToWorld({ t: 0.7, n: 0.4 }, p0, p3);
        expect(b.p1.x).toBeCloseTo(p1.x);
        expect(b.p1.y).toBeCloseTo(p1.y);
        expect(b.p2.x).toBeCloseTo(p2.x);
        expect(b.p2.y).toBeCloseTo(p2.y);
        expect(graph.version).toBe(2);
    });

    it("saves a sheet that holds only a label", () => {
        const storage = memoryStorage();
        saveGraph(graphReducer(emptyGraph(), { type: "addLabel", id: "l", x: 0, y: 0, text: "a" }), storage);
        expect(JSON.parse(storage.getItem(STORAGE_KEY)).labels.l.text).toBe("a");
    });

    it("round-trips labelPosition, custom colours, new structural marks, and expansions", () => {
        const storage = memoryStorage();
        const graph = [
            { type: "addAtom", id: "b1", atomType: "barDown", x: 0, y: 50 },
            { type: "addAtom", id: "b2", atomType: "barUp", x: 0, y: -50 },
            { type: "addAtom", id: "v", atomType: "verticalEllipsis", x: 50, y: 0 },
            { type: "addEdge", id: "e", from: { atom: "b2", port: "bottom" }, to: { atom: "b1", port: "top" } },
            { type: "setEdgeProps", id: "e", props: { color: "Periwinkle", leftText: "a", labelPosition: "bottom" } },
            { type: "addExpansion", id: "ex", x1: -50, y1: -50, x2: 50, y2: 50, apexX: 25, direction: "up" },
        ].reduce(graphReducer, emptyGraph());
        saveGraph(graph, storage);
        expect(loadGraph(storage)).toEqual(graph);
    });

    it("serialises and parses exported JSON files, rejecting invalid files", () => {
        const graph = sample();
        expect(parseGraph(serializeGraph(graph))).toEqual(graph);
        expect(parseGraph("{not json")).toBeNull();
        expect(parseGraph(JSON.stringify({ hello: "world" }))).toBeNull();
    });
});
