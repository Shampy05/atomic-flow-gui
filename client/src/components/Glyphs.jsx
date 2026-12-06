import React from "react";

/*
 * Chalk drawings of each atom for the palette, and the small icon set used in
 * the shell.
 */

const DOT = (cx, cy, r) =>
    `M${cx - r},${cy} a${r},${r} 0 1,0 ${2 * r},0 a${r},${r} 0 1,0 ${-2 * r},0`;

const ATOM_PATHS = {
    upwardTriangle: { d: "M28 5 L49 39 L7 39 Z" },
    downwardTriangle: { d: "M7 5 L49 5 L28 39 Z" },
    upwardTriangleFilled: { d: "M28 5 L49 39 L7 39 Z", filled: true },
    downwardTriangleFilled: { d: "M7 5 L49 5 L28 39 Z", filled: true },
    upwardCurvedLine: { d: "M6 14 Q28 36 50 14" },   // cup: \afiu, legs up
    downwardCurvedLine: { d: "M6 30 Q28 8 50 30" },  // cap: \afid, legs down
    circleFilled: { d: DOT(28, 22, 9), filled: true },
    frame: { d: "M8 7 H48 V37 H8 Z" },                 // \affr
    frameShaded: { d: "M8 7 H48 V37 H8 Z", shaded: true }, // \affrb
    label: { d: DOT(38, 22, 2.5), filled: true, text: { x: 31, y: 22, value: "a" } }, // \afll: text left of a point
};

/**
 * Chalk drawing of an atom, matching the shape placed on the sheet.
 *
 * @param {object} props
 * @param {string} props.type - shape type id
 */
export const AtomGlyph = ({ type }) => {
    const shape = ATOM_PATHS[type];
    if (!shape) return null;
    return (
        <svg viewBox="0 0 56 44" aria-hidden="true" focusable="false">
            <path className={["chalk-stroke", shape.filled && "chalk-fill", shape.shaded && "chalk-shade"].filter(Boolean).join(" ")} d={shape.d} />
            {shape.text && <text className="chalk-text" x={shape.text.x} y={shape.text.y}>{shape.text.value}</text>}
        </svg>
    );
};

const icon = (children) => (props) => (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...props}>
        {children}
    </svg>
);

export const IconMinus = icon(<path d="M3.5 8h9" />);
export const IconPlus = icon(<path d="M8 3.5v9M3.5 8h9" />);
export const IconGrid = icon(<path d="M2.5 5.5h11M2.5 10.5h11M5.5 2.5v11M10.5 2.5v11" />);
export const IconKeyboard = icon(
    <>
        <path d="M1.5 4.5h13v7h-13z" />
        <path d="M4 7h.01M6.5 7h.01M9 7h.01M11.5 7h.01M5 9.5h6" />
    </>
);
export const IconCopy = icon(
    <>
        <path d="M5.5 5.5h8v8h-8z" />
        <path d="M10.5 5.5v-3h-8v8h3" />
    </>
);
export const IconCheck = icon(<path d="M3 8.5l3.2 3L13 4.5" />);

export const Dot = () => (
    <svg viewBox="0 0 8 8" aria-hidden="true" focusable="false">
        <path d={DOT(4, 4, 3.5)} fill="currentColor" />
    </svg>
);

export const Wordmark = () => (
    <svg viewBox="0 0 22 20" aria-hidden="true" focusable="false">
        <path d="M8 9 L14 19 L2 19 Z" fill="var(--chalk)" stroke="var(--chalk)" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M8 9 C8 3 13 1.5 20 1.5" fill="none" stroke="var(--chalk)" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
);
