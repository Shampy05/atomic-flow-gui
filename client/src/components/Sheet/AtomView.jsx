import React from "react";
import { ATOM_GEOMETRY, ATOM_SCALE, ATOM_SIZE, LOCAL_SIZE, PORT_RADIUS, isCompactMark } from "../../graph/geometry";

/** Stroke width of an edge in world units (.edge-stroke in App.css). */
const EDGE_WIDTH = 2;

/** Half the side of the selection mark and hit area, in world units. */
const MARK = ATOM_SIZE / 2 - 6;

/** The same for a marker, which sits on stub ends close beside atoms. */
const MARKER_MARK = 14;

/**
 * Draws an atom's shape from its geometry, in the atom's 50×50 local box.
 *
 * @param {object} props
 * @param {object} props.shape - ATOM_GEOMETRY[type].shape
 *
 * @returns {JSX.Element}
 */
export const AtomShape = ({ shape }) => {
    const className = ["atom-shape", shape.filled && "atom-shape--filled", shape.guide && "atom-shape--guide"].filter(Boolean).join(" ");
    switch (shape.kind) {
        case "polygon":
            return <polygon className={className} points={shape.points.map(p => p.join(",")).join(" ")} />;
        case "circle":
            return <circle className={className} cx={shape.cx} cy={shape.cy} r={shape.r} />;
        case "dots":
            return (
                <>
                    {shape.points.map(([cx, cy], i) => (
                        <circle key={i} className="atom-shape atom-shape--filled" cx={cx} cy={cy} r={shape.r} />
                    ))}
                </>
            );
        default:
            return <path className={className} d={shape.d} />;
    }
};

/**
 * A placed atom: its drawing, its ports, its key letter and, when selected,
 * the dashed selection mark. Positioned by its centre in world units.
 *
 * Pointer handling lives in useSheetPointer; this component only marks its
 * elements with data attributes (data-atom) for it to find.
 *
 * @param {object} props
 * @param {object} props.atom - { id, type, x, y }
 * @param {string|null} props.keyLabel - key letter matching the index entry
 * (null for a marker, which has no entry)
 * @param {boolean} props.selected
 * @param {boolean} props.receded - another atom's selection pushes this one back
 * @param {Set<string>} props.occupied - "atomId:port" keys already holding an edge
 * @param {Set<string>} props.unavailable - "atomId:port" keys no new edge can use
 * (occupied, or no macro draws them with the ports in use); these are hidden
 * @param {object|null} props.drawing - while an edge is drawn: { from, target }
 *
 * @returns {JSX.Element}
 */
const AtomView = ({ atom, keyLabel, selected, receded, occupied, unavailable, drawing }) => {
    const geometry = ATOM_GEOMETRY[atom.type];
    if (!geometry) return null;

    const portClass = (port) => {
        const key = `${atom.id}:${port}`;
        const classes = ["node"];
        if (occupied.has(key)) classes.push("node--occupied");
        else if (unavailable.has(key)) classes.push("node--unavailable");
        if (drawing) {
            const isSource = drawing.from.atom === atom.id && drawing.from.port === port;
            const isTarget = drawing.target && drawing.target.atom === atom.id && drawing.target.port === port;
            if (isSource || isTarget) classes.push("node--target");
            else if (drawing.from.atom !== atom.id && !unavailable.has(key)) classes.push("node--candidate");
        }
        return classes.join(" ");
    };

    const stubs = geometry.stubs || {};
    const mark = isCompactMark(atom.type) ? MARKER_MARK : MARK;
    const portRadius = geometry.portRadius || PORT_RADIUS;

    const className = ["atom", selected && "atom--selected", receded && "atom--receded"].filter(Boolean).join(" ");

    return (
        <g className={className} transform={`translate(${atom.x},${atom.y})`} data-atom={atom.id}>
            <rect className="atom-hit" x={-mark} y={-mark} width={mark * 2} height={mark * 2} />
            {selected && <rect className="atom-mark" x={-mark} y={-mark} width={mark * 2} height={mark * 2} rx={3} />}
            <g transform={`scale(${ATOM_SCALE}) translate(${-LOCAL_SIZE / 2},${-LOCAL_SIZE / 2})`}>
                {Object.keys(stubs).filter(port => occupied.has(`${atom.id}:${port}`)).map(port => (
                    // A stub carries its edge on, so it is drawn at the edge's width.
                    <path key={port} className="atom-shape" d={stubs[port]} strokeWidth={EDGE_WIDTH / ATOM_SCALE} />
                ))}
                <AtomShape shape={geometry.shape} />
                {Object.entries(geometry.ports).map(([port, p]) => (
                    <circle key={port} className={portClass(port)} cx={p.x} cy={p.y} r={portRadius} data-port={port} />
                ))}
            </g>
            {keyLabel && (
                <g className="atom-key" transform={`translate(${-ATOM_SIZE / 2 - 9},${-ATOM_SIZE / 2 - 7})`} aria-hidden="true">
                    <rect width={Math.max(22, 8 + keyLabel.length * 8)} height={18} rx={3} />
                    <text x={Math.max(22, 8 + keyLabel.length * 8) / 2} y={13}>{keyLabel}</text>
                </g>
            )}
        </g>
    );
};

export default AtomView;
