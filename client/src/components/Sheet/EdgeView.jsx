import React from "react";
import { bezierNormal, bezierPath, bezierPoint, offsetPath } from "../../graph/geometry";
import { resolveLatexColor } from "../../constants";

/** Half the gap between the two strokes of a double edge, in world units. */
const DOUBLE_OFFSET = 3.5;

/**
 * Length of the pinch at each end of a double edge, in world units: its two
 * strokes meet at the port so they join the atom's single line cleanly.
 */
const DOUBLE_TAPER = 24;

/** Distance of the side labels from the curve, in world units. */
const LABEL_OFFSET = 15;

const labelParamFor = (edge, bezier) => {
    if (edge.style === "dotted" || !edge.labelPosition || edge.labelPosition === "auto") return 0.5;
    const dy = bezier.p3.y - bezier.p0.y;
    if (Math.abs(dy) < 1) return 0.5;
    const p0IsTop = dy > 0;
    if (edge.labelPosition === "top") return p0IsTop ? 0.22 : 0.78;
    return p0IsTop ? 0.78 : 0.22;
};

/**
 * An edge: its stroke (two parallel strokes for a double edge, dots for a
 * dotted one, or a white mask with a faint editing guide), its side labels,
 * and a wide invisible stroke that makes it easy to click.
 *
 * @param {object} props
 * @param {object} props.edge - the edge from the graph
 * @param {object} props.bezier - its curve, from edgeBezier
 * @param {boolean} props.selected
 * @param {boolean} props.receded
 *
 * @returns {JSX.Element}
 */
const EdgeView = ({ edge, bezier, selected, receded }) => {
    const d = bezierPath(bezier);
    const { swatch: stroke, isMask } = resolveLatexColor(edge.color);
    const labelT = labelParamFor(edge, bezier);
    const mid = bezierPoint(bezier, labelT);
    // The left label sits on the sheet's left of the edge (above, for a level
    // edge), matching the macros' a|b order, whichever way the edge was drawn.
    const n = bezierNormal(bezier, labelT);
    const pointsLeft = n.x < -1e-6 || (Math.abs(n.x) <= 1e-6 && n.y < 0);
    const normal = pointsLeft ? n : { x: -n.x, y: -n.y };
    const className = ["edge", selected && "edge--selected", receded && "edge--receded"].filter(Boolean).join(" ");

    const doubleA = edge.style === "double" ? offsetPath(bezier, -DOUBLE_OFFSET, 32, DOUBLE_TAPER) : null;
    const doubleB = edge.style === "double" ? offsetPath(bezier, DOUBLE_OFFSET, 32, DOUBLE_TAPER) : null;

    return (
        <g className={className} data-edge={edge.id}>
            <path className="edge-hit" d={d} />
            {isMask && edge.style !== "dotted" && (
                edge.style === "double" ? (
                    <>
                        <path className="edge-stroke edge-stroke--mask-guide" d={doubleA} />
                        <path className="edge-stroke edge-stroke--mask-guide" d={doubleB} />
                    </>
                ) : (
                    <path className="edge-stroke edge-stroke--mask-guide" d={d} />
                )
            )}
            {edge.style === "dotted" ? (
                <path className="edge-stroke edge-stroke--dotted" d={d} stroke={stroke} />
            ) : edge.style === "double" ? (
                <>
                    <path className="edge-stroke" d={doubleA} stroke={stroke} />
                    <path className="edge-stroke" d={doubleB} stroke={stroke} />
                </>
            ) : (
                <path className="edge-stroke" d={d} stroke={stroke} />
            )}
            {edge.leftText && (
                <text className="edge-label" x={mid.x + normal.x * LABEL_OFFSET} y={mid.y + normal.y * LABEL_OFFSET}>
                    {edge.leftText}
                </text>
            )}
            {edge.rightText && (
                <text className="edge-label" x={mid.x - normal.x * LABEL_OFFSET} y={mid.y - normal.y * LABEL_OFFSET}>
                    {edge.rightText}
                </text>
            )}
        </g>
    );
};

/**
 * The selected edge's two tangent handles, each joined to its end of the edge
 * by a dashed guide. Sized in screen pixels whatever the zoom.
 *
 * @param {object} props
 * @param {object} props.bezier - the edge's curve
 * @param {number} props.zoom
 *
 * @returns {JSX.Element}
 */
export const EdgeHandles = ({ bezier, zoom }) => {
    const { p0, p1, p2, p3 } = bezier;
    const r = 5 / zoom;
    return (
        <g className="edge-handles">
            <line className="edge-guide" x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} />
            <line className="edge-guide" x1={p3.x} y1={p3.y} x2={p2.x} y2={p2.y} />
            <circle className="edge-handle" cx={p1.x} cy={p1.y} r={r} data-handle="h1">
                <title>Drag to bend this end of the edge</title>
            </circle>
            <circle className="edge-handle" cx={p2.x} cy={p2.y} r={r} data-handle="h2">
                <title>Drag to bend this end of the edge</title>
            </circle>
        </g>
    );
};

export default EdgeView;
