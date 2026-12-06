import { graphReducer } from "./reducer";
import { withHistory, initHistory } from "./history";
import { emptyGraph } from "./model";

const reduceAll = (state, actions) => actions.reduce(graphReducer, state);

const twoAtoms = () => reduceAll(emptyGraph(), [
    { type: "addAtom", id: "a", atomType: "upwardTriangle", x: 0, y: 0 },
    { type: "addAtom", id: "b", atomType: "downwardTriangle", x: 0, y: -200 },
]);

describe("graphReducer", () => {
    it("adds atoms in order and ignores unknown types", () => {
        const graph = reduceAll(twoAtoms(), [{ type: "addAtom", id: "c", atomType: "hexagon", x: 0, y: 0 }]);
        expect(graph.order.atoms).toEqual(["a", "b"]);
    });

    it("adds straight edges between different atoms only", () => {
        let graph = reduceAll(twoAtoms(), [
            { type: "addEdge", id: "e", from: { atom: "a", port: "top" }, to: { atom: "b", port: "bottom" } },
            { type: "addEdge", id: "self", from: { atom: "a", port: "top" }, to: { atom: "a", port: "bottomLeft" } },
        ]);
        expect(graph.order.edges).toEqual(["e"]);
        expect(graph.edges.e.h1.n).toBe(0);
        expect(graph.edges.e.style).toBe("single");
    });

    it("moving an atom keeps edge handles untouched", () => {
        let graph = reduceAll(twoAtoms(), [
            { type: "addEdge", id: "e", from: { atom: "a", port: "top" }, to: { atom: "b", port: "bottom" } },
            { type: "setEdgeHandle", id: "e", which: "h1", value: { t: 0.2, n: 0.4 } },
        ]);
        const before = graph.edges.e;
        graph = graphReducer(graph, { type: "moveAtom", id: "b", x: 300, y: -200 });
        expect(graph.edges.e).toBe(before);
        expect(graph.atoms.b.x).toBe(300);
    });

    it("removing an atom removes its edges", () => {
        let graph = reduceAll(twoAtoms(), [
            { type: "addEdge", id: "e", from: { atom: "a", port: "top" }, to: { atom: "b", port: "bottom" } },
            { type: "removeAtom", id: "b" },
        ]);
        expect(graph.order).toEqual({ atoms: ["a"], edges: [], frames: [], expansions: [], labels: [] });
        expect(graph.edges).toEqual({});
    });

    it("sets only known edge properties", () => {
        let graph = reduceAll(twoAtoms(), [
            { type: "addEdge", id: "e", from: { atom: "a", port: "top" }, to: { atom: "b", port: "bottom" } },
            { type: "setEdgeHandle", id: "e", which: "h1", value: { t: 0.25, n: 0.5 } },
            { type: "setEdgeProps", id: "e", props: { color: "red", leftText: "a", style: "double", from: "x", straighten: true } },
        ]);
        expect(graph.edges.e).toMatchObject({
            color: "red",
            leftText: "a",
            style: "double",
            from: { atom: "a" },
            h1: { t: 0.4, n: 0 },
            h2: { t: 0.4, n: 0 },
        });
    });

    it("aligns every atom to the grid", () => {
        let graph = reduceAll(twoAtoms(), [
            { type: "moveAtom", id: "a", x: 140, y: 61 },
            { type: "alignAll" },
        ]);
        expect(graph.atoms.a).toMatchObject({ x: 100, y: 100 });
    });
});

describe("withHistory", () => {
    const reducer = withHistory(graphReducer);
    const start = () => initHistory(twoAtoms());

    it("undoes and redoes ordinary actions", () => {
        let state = reducer(start(), { type: "removeAtom", id: "b" });
        expect(state.present.order.atoms).toEqual(["a"]);
        state = reducer(state, { type: "undo" });
        expect(state.present.order.atoms).toEqual(["a", "b"]);
        state = reducer(state, { type: "redo" });
        expect(state.present.order.atoms).toEqual(["a"]);
    });

    it("records a whole drag as one undo step", () => {
        let state = start();
        [50, 100, 200].forEach(x => { state = reducer(state, { type: "moveAtom", id: "a", x, y: 0, transient: true }); });
        expect(state.past).toHaveLength(0);
        state = reducer(state, { type: "commit" });
        expect(state.past).toHaveLength(1);
        expect(state.present.atoms.a.x).toBe(200);
        state = reducer(state, { type: "undo" });
        expect(state.present.atoms.a.x).toBe(0);
    });

    it("a click without a drag adds no step", () => {
        const state = start();
        expect(reducer(state, { type: "moveAtom", id: "a", x: 0, y: 0, transient: true })).toBe(state);
        expect(reducer(state, { type: "commit" })).toBe(state);
    });

    it("cancel returns to where the gesture started", () => {
        let state = reducer(start(), { type: "moveAtom", id: "a", x: 300, y: 0, transient: true });
        state = reducer(state, { type: "cancel" });
        expect(state.present.atoms.a.x).toBe(0);
        expect(state.pending).toBeNull();
    });

    it("a new action clears redo", () => {
        let state = reducer(start(), { type: "removeAtom", id: "b" });
        state = reducer(state, { type: "undo" });
        state = reducer(state, { type: "removeAtom", id: "a" });
        expect(state.future).toHaveLength(0);
    });

    it("ignores actions that change nothing", () => {
        const state = start();
        expect(reducer(state, { type: "removeAtom", id: "zzz" })).toBe(state);
    });
});

describe("frames and labels", () => {
    const frame = (props = {}) => reduceAll(emptyGraph(), [
        { type: "addFrame", id: "f", x1: 100, y1: 50, x2: -100, y2: -50, ...props },
    ]);

    it("adds a frame from any two opposite corners, ordered", () => {
        const graph = frame();
        expect(graph.frames.f).toEqual({ id: "f", x1: -100, y1: -50, x2: 100, y2: 50, background: false });
        expect(graph.order.frames).toEqual(["f"]);
    });

    it("refuses a frame with no width or height", () => {
        const empty = emptyGraph();
        expect(graphReducer(empty, { type: "addFrame", id: "f", x1: 0, y1: 0, x2: 0, y2: 100 })).toBe(empty);
        const graph = frame();
        expect(graphReducer(graph, { type: "setFrame", id: "f", x2: -100 })).toBe(graph);
    });

    it("moves a corner, turns shading on, and removes a frame", () => {
        let graph = graphReducer(frame(), { type: "setFrame", id: "f", x2: 200, background: true });
        expect(graph.frames.f).toEqual({ id: "f", x1: -100, y1: -50, x2: 200, y2: 50, background: true });
        // Dragging a corner past the opposite one flips the frame rather than breaking it.
        graph = graphReducer(graph, { type: "setFrame", id: "f", x1: 300 });
        expect([graph.frames.f.x1, graph.frames.f.x2]).toEqual([200, 300]);
        graph = graphReducer(graph, { type: "removeFrame", id: "f" });
        expect(graph.frames).toEqual({});
        expect(graph.order.frames).toEqual([]);
    });

    it("adds, edits and removes a label", () => {
        let graph = reduceAll(emptyGraph(), [{ type: "addLabel", id: "l", x: 25, y: -50, text: "\\bar a" }]);
        expect(graph.labels.l).toEqual({ id: "l", x: 25, y: -50, text: "\\bar a", side: "left" });
        graph = graphReducer(graph, { type: "setLabel", id: "l", side: "right", x: 50 });
        expect(graph.labels.l).toEqual({ id: "l", x: 50, y: -50, text: "\\bar a", side: "right" });
        expect(graphReducer(graph, { type: "setLabel", id: "l", side: "up" })).toBe(graph);
        graph = graphReducer(graph, { type: "removeLabel", id: "l" });
        expect(graph.order.labels).toEqual([]);
    });

    it("keeps frames and labels when an atom is removed, and clears them with the sheet", () => {
        let graph = reduceAll(twoAtoms(), [
            { type: "addFrame", id: "f", x1: 0, y1: 0, x2: 100, y2: 100 },
            { type: "addLabel", id: "l", x: 0, y: 0, text: "a" },
            { type: "removeAtom", id: "a" },
        ]);
        expect(graph.order.frames).toEqual(["f"]);
        expect(graph.order.labels).toEqual(["l"]);
        graph = reduceAll(emptyGraph(), [{ type: "addLabel", id: "l", x: 0, y: 0 }, { type: "clear" }]);
        expect(graph).toEqual(emptyGraph());
    });
});

describe("expansions and vertical inversion", () => {
    it("adds, resizes, clamps apex, flips and removes an expansion", () => {
        let graph = reduceAll(emptyGraph(), [
            { type: "addExpansion", id: "ex", x1: 200, y1: 100, x2: 0, y2: 0, direction: "up" },
        ]);
        expect(graph.expansions.ex).toEqual({ id: "ex", x1: 0, y1: 0, x2: 200, y2: 100, apexX: 100, direction: "up" });

        // Apex is clamped inside [x1, x2].
        graph = graphReducer(graph, { type: "setExpansion", id: "ex", apexX: 500 });
        expect(graph.expansions.ex.apexX).toBe(200);

        // Single-expansion flip toggles direction.
        graph = graphReducer(graph, { type: "flipVertical", id: "ex" });
        expect(graph.expansions.ex.direction).toBe("down");

        graph = graphReducer(graph, { type: "removeExpansion", id: "ex" });
        expect(graph.order.expansions).toEqual([]);
    });

    it("flips a single atom in place and remaps its attached ports", () => {
        let graph = reduceAll(twoAtoms(), [
            { type: "addEdge", id: "e", from: { atom: "a", port: "top" }, to: { atom: "b", port: "bottom" } },
            { type: "flipVertical", id: "a" },
        ]);
        expect(graph.atoms.a.type).toBe("downwardTriangle");
        expect(graph.edges.e.from).toEqual({ atom: "a", port: "bottom" });
        expect(graph.edges.e.to).toEqual({ atom: "b", port: "bottom" });
    });

    it("inverts the entire sheet vertically while keeping grid alignment", () => {
        let graph = reduceAll(emptyGraph(), [
            { type: "addAtom", id: "u", atomType: "upwardTriangle", x: 0, y: 0 },
            { type: "addAtom", id: "o1", atomType: "openEnd", x: 100, y: -100 },
            { type: "addAtom", id: "o2", atomType: "openEnd", x: 100, y: 100 },
            { type: "addEdge", id: "e1", from: { atom: "u", port: "top" }, to: { atom: "o1", port: "bottom" } },
            { type: "addEdge", id: "e2", from: { atom: "o1", port: "bottom" }, to: { atom: "o2", port: "top" } },
            { type: "setEdgeProps", id: "e2", props: { labelPosition: "top", leftText: "a" } },
            { type: "addFrame", id: "f", x1: -50, y1: -100, x2: 50, y2: -25 },
            { type: "addExpansion", id: "ex", x1: -50, y1: -100, x2: 50, y2: 0, direction: "down" },
            { type: "addLabel", id: "l", x: 25, y: -50, text: "x" },
        ]);
        graph = graphReducer(graph, { type: "flipVertical" });
        expect(graph.atoms.u).toMatchObject({ type: "downwardTriangle", x: 0, y: 0 });
        expect(graph.atoms.o1.y).toBe(100);
        expect(graph.atoms.o2.y).toBe(-100);
        expect(graph.edges.e1.from).toEqual({ atom: "u", port: "bottom" });
        expect(graph.edges.e1.to).toEqual({ atom: "o1", port: "top" });
        expect(graph.edges.e2.labelPosition).toBe("bottom");
        expect(graph.frames.f).toMatchObject({ y1: 25, y2: 100 });
        expect(graph.expansions.ex).toMatchObject({ y1: 0, y2: 100, direction: "up" });
        expect(graph.labels.l.y).toBe(50);
    });
});

describe("bulk selection actions", () => {
    const reducer = withHistory(graphReducer);

    it("moves a whole multi-selection in one undo step", () => {
        const base = reduceAll(twoAtoms(), [
            { type: "addEdge", id: "e", from: { atom: "a", port: "top" }, to: { atom: "b", port: "bottom" } },
            { type: "addFrame", id: "f", x1: -50, y1: -250, x2: 50, y2: 50 },
            { type: "addExpansion", id: "ex", x1: -50, y1: -100, x2: 50, y2: 0, apexX: 25, direction: "down" },
            { type: "addLabel", id: "l", x: 25, y: -100, text: "a" },
        ]);
        const ids = { atoms: ["a", "b"], frames: ["f"], expansions: ["ex"], labels: ["l"] };

        let state = initHistory(base);
        state = reducer(state, { type: "moveSelection", ids, dx: 100, dy: 50, transient: true });
        state = reducer(state, { type: "moveSelection", ids, dx: 100, dy: 50, transient: true });
        state = reducer(state, { type: "commit" });

        expect(state.past).toHaveLength(1);
        expect(state.present.atoms.a).toMatchObject({ x: 200, y: 100 });
        expect(state.present.atoms.b).toMatchObject({ x: 200, y: -100 });
        expect(state.present.frames.f).toMatchObject({ x1: 150, y1: -150, x2: 250, y2: 150 });
        expect(state.present.expansions.ex).toMatchObject({ x1: 150, y1: 0, x2: 250, y2: 100, apexX: 225 });
        expect(state.present.labels.l).toMatchObject({ x: 225, y: 0 });

        state = reducer(state, { type: "undo" });
        expect(state.present).toEqual(base);
    });

    it("removes an entire selection (atoms, attached edges, frames, expansions, labels) in one step", () => {
        const base = reduceAll(twoAtoms(), [
            { type: "addAtom", id: "keep", atomType: "circleFilled", x: 300, y: 0 },
            { type: "addEdge", id: "e", from: { atom: "a", port: "top" }, to: { atom: "b", port: "bottom" } },
            { type: "addFrame", id: "f", x1: -50, y1: -250, x2: 50, y2: 50 },
            { type: "addLabel", id: "l", x: 25, y: -100, text: "a" },
        ]);
        let state = initHistory(base);
        state = reducer(state, {
            type: "removeSelection",
            items: [{ kind: "atom", id: "a" }, { kind: "frame", id: "f" }, { kind: "label", id: "l" }],
        });
        expect(state.present.order).toEqual({ atoms: ["b", "keep"], edges: [], frames: [], expansions: [], labels: [] });

        state = reducer(state, { type: "undo" });
        expect(state.present).toEqual(base);
    });

    it("duplicates selected atoms, internal edges, frames, expansions and labels in one undo step", () => {
        const base = reduceAll(twoAtoms(), [
            { type: "addAtom", id: "outside", atomType: "circleFilled", x: 300, y: 0 },
            { type: "addEdge", id: "internal", from: { atom: "a", port: "top" }, to: { atom: "b", port: "bottom" } },
            { type: "setEdgeProps", id: "internal", props: { color: "red", leftText: "p" } },
            { type: "addEdge", id: "crossing", from: { atom: "a", port: "bottomLeft" }, to: { atom: "outside", port: "top" } },
            { type: "addFrame", id: "f", x1: -50, y1: -250, x2: 50, y2: 50 },
            { type: "addExpansion", id: "ex", x1: -50, y1: -100, x2: 50, y2: 0, apexX: 25, direction: "down" },
            { type: "addLabel", id: "l", x: 25, y: -100, text: "a" },
        ]);
        const idMap = {
            atom: { a: "a2", b: "b2" },
            edge: { internal: "internal2" },
            frame: { f: "f2" },
            expansion: { ex: "ex2" },
            label: { l: "l2" },
        };
        let state = initHistory(base);
        state = reducer(state, {
            type: "duplicateSelection",
            items: [
                { kind: "atom", id: "a" },
                { kind: "atom", id: "b" },
                { kind: "frame", id: "f" },
                { kind: "expansion", id: "ex" },
                { kind: "label", id: "l" },
            ],
            idMap,
            dx: 200,
            dy: 100,
        });

        expect(state.present.atoms.a2).toMatchObject({ type: "upwardTriangle", x: 200, y: 100 });
        expect(state.present.atoms.b2).toMatchObject({ type: "downwardTriangle", x: 200, y: -100 });
        expect(state.present.edges.internal2).toMatchObject({
            from: { atom: "a2", port: "top" },
            to: { atom: "b2", port: "bottom" },
            color: "red",
            leftText: "p",
        });
        expect(state.present.order.edges).toEqual(["internal", "crossing", "internal2"]);
        expect(state.present.frames.f2).toMatchObject({ x1: 150, y1: -150, x2: 250, y2: 150 });
        expect(state.present.expansions.ex2).toMatchObject({ x1: 150, y1: 0, x2: 250, y2: 100, apexX: 225 });
        expect(state.present.labels.l2).toMatchObject({ x: 225, y: 0, text: "a" });

        state = reducer(state, { type: "undo" });
        expect(state.present).toEqual(base);
    });
});
