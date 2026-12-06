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
    upwardCurvedLine: { d: "M10 8 C10 34 46 34 46 8" },   // cup: \afiu, legs up
    downwardCurvedLine: { d: "M10 36 C10 10 46 10 46 36" }, // cap: \afid, legs down
    circleFilled: { d: DOT(28, 22, 9), filled: true },
    openEnd: { d: `M28 4 V18.8 M28 25.2 V40 ${DOT(28, 22, 3.2)}` }, // a line through an open end
    barDown: { d: "M16 25 H40 M28 25 V9" },             // \afbd
    barUp: { d: "M16 19 H40 M28 19 V35" },               // \afbu
    verticalEllipsis: { d: `${DOT(28, 12, 1.8)} ${DOT(28, 22, 1.8)} ${DOT(28, 32, 1.8)}`, filled: true }, // \afvdj
    expansionDown: { d: "M28 7 L47 37 H9 Z" },           // \afexpd
    expansionUp: { d: "M9 7 H47 L28 37 Z" },             // \afexpu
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
export const IconFlipVertical = icon(
    <>
        <path d="M2 8h12" strokeDasharray="2 2" />
        <path d="M5 5.5L8 2.5l3 3M5 10.5l3 3 3-3" />
    </>
);
export const IconSliders = icon(
    <>
        <path d="M2.5 5h11M2.5 11h11" />
        <circle cx="6" cy="5" r="1.5" fill="var(--slate)" />
        <circle cx="10.5" cy="11" r="1.5" fill="var(--slate)" />
    </>
);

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
