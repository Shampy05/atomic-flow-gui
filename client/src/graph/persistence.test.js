import { loadGraph, saveGraph, validateGraph, STORAGE_KEY } from "./persistence";
import { graphReducer } from "./reducer";
import { emptyGraph } from "./model";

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
        expect(clean.order).toEqual({ atoms: ["a"], edges: [], frames: [], labels: [] });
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

    it("saves a sheet that holds only a label", () => {
        const storage = memoryStorage();
        saveGraph(graphReducer(emptyGraph(), { type: "addLabel", id: "l", x: 0, y: 0, text: "a" }), storage);
        expect(JSON.parse(storage.getItem(STORAGE_KEY)).labels.l.text).toBe("a");
    });
});
