import React from "react";
import { ATOM_GEOMETRY, ATOM_SCALE, ATOM_SIZE, LOCAL_SIZE } from "../../graph/geometry";

/** Half the side of the selection mark and hit area, in world units. */
const MARK = ATOM_SIZE / 2 - 6;

/**
 * Draws an atom's shape from its geometry, in the atom's 50×50 local box.
 *
 * @param {object} props
 * @param {object} props.shape - ATOM_GEOMETRY[type].shape
 *
 * @returns {JSX.Element}
 */
export const AtomShape = ({ shape }) => {
    const className = shape.filled ? "atom-shape atom-shape--filled" : "atom-shape";
    switch (shape.kind) {
        case "polygon":
            return <polygon className={className} points={shape.points.map(p => p.join(",")).join(" ")} />;
        case "circle":
            return <circle className={className} cx={shape.cx} cy={shape.cy} r={shape.r} />;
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
 * @param {string} props.keyLabel - key letter matching the index entry
 * @param {boolean} props.selected
 * @param {boolean} props.receded - another atom's selection pushes this one back
 * @param {Set<string>} props.occupied - "atomId:port" keys already holding an edge
 * @param {object|null} props.drawing - while an edge is drawn: { from, target }
 *
 * @returns {JSX.Element}
 */
const AtomView = ({ atom, keyLabel, selected, receded, occupied, drawing }) => {
    const geometry = ATOM_GEOMETRY[atom.type];
    if (!geometry) return null;

    const portClass = (port) => {
        const key = `${atom.id}:${port}`;
        const classes = ["node"];
        if (occupied.has(key)) classes.push("node--occupied");
        if (drawing) {
            const isSource = drawing.from.atom === atom.id && drawing.from.port === port;
            const isTarget = drawing.target && drawing.target.atom === atom.id && drawing.target.port === port;
            if (isSource || isTarget) classes.push("node--target");
            else if (drawing.from.atom !== atom.id && !occupied.has(key)) classes.push("node--candidate");
        }
        return classes.join(" ");
    };

    const className = ["atom", selected && "atom--selected", receded && "atom--receded"].filter(Boolean).join(" ");

    return (
        <g className={className} transform={`translate(${atom.x},${atom.y})`} data-atom={atom.id}>
            <rect className="atom-hit" x={-MARK} y={-MARK} width={MARK * 2} height={MARK * 2} />
            {selected && <rect className="atom-mark" x={-MARK} y={-MARK} width={MARK * 2} height={MARK * 2} rx={3} />}
            <g transform={`scale(${ATOM_SCALE}) translate(${-LOCAL_SIZE / 2},${-LOCAL_SIZE / 2})`}>
                <AtomShape shape={geometry.shape} />
                {Object.entries(geometry.ports).map(([port, p]) => (
                    <circle key={port} className={portClass(port)} cx={p.x} cy={p.y} r={3} data-port={port} />
                ))}
            </g>
            <g className="atom-key" transform={`translate(${-ATOM_SIZE / 2 - 9},${-ATOM_SIZE / 2 - 7})`} aria-hidden="true">
                <rect width={Math.max(22, 8 + keyLabel.length * 8)} height={18} rx={3} />
                <text x={Math.max(22, 8 + keyLabel.length * 8) / 2} y={13}>{keyLabel}</text>
            </g>
        </g>
    );
};

export default AtomView;
