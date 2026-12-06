import React from "react";

/** Gap between a label's point and its text, in world units. */
const LABEL_GAP = 7;

/** Rough width of one character of label text, for the selection mark. */
const CHAR_WIDTH = 9;

/**
 * A frame (\affr, or \affrb when shaded). Only its border takes the pointer,
 * so atoms and empty sheet inside it stay reachable. Pointer handling lives in
 * useSheetPointer; this component only marks its border with data-frame.
 *
 * @param {object} props
 * @param {object} props.frame - { id, x1, y1, x2, y2, background }
 * @param {boolean} props.selected
 *
 * @returns {JSX.Element}
 */
export const FrameView = ({ frame, selected }) => {
    const box = { x: frame.x1, y: frame.y1, width: frame.x2 - frame.x1, height: frame.y2 - frame.y1 };
    const className = ["frame", selected && "frame--selected"].filter(Boolean).join(" ");
    return (
        <g className={className}>
            <rect className={frame.background ? "frame-shape frame-shape--shaded" : "frame-shape"} {...box} />
            <rect className="frame-hit" {...box} data-frame={frame.id} />
        </g>
    );
};

/**
 * The selected frame's four corner handles. Sized in screen pixels whatever
 * the zoom.
 *
 * @param {object} props
 * @param {object} props.frame
 * @param {number} props.zoom
 *
 * @returns {JSX.Element}
 */
export const FrameHandles = ({ frame, zoom }) => {
    const s = 9 / zoom;
    const corners = { nw: [frame.x1, frame.y1], ne: [frame.x2, frame.y1], sw: [frame.x1, frame.y2], se: [frame.x2, frame.y2] };
    return (
        <g className="frame-handles">
            {Object.entries(corners).map(([corner, [x, y]]) => (
                <rect
                    key={corner}
                    className={`frame-handle frame-handle--${corner}`}
                    x={x - s / 2}
                    y={y - s / 2}
                    width={s}
                    height={s}
                    data-frame-handle={corner}
                >
                    <title>Drag to resize the frame</title>
                </rect>
            ))}
        </g>
    );
};

/**
 * A frame being drawn with the frame tool.
 *
 * @param {object} props
 * @param {object} props.marquee - { x1, y1, x2, y2 }, any two opposite corners
 *
 * @returns {JSX.Element}
 */
export const FramePreview = ({ marquee }) => (
    <rect
        className="frame-preview"
        x={Math.min(marquee.x1, marquee.x2)}
        y={Math.min(marquee.y1, marquee.y2)}
        width={Math.abs(marquee.x2 - marquee.x1)}
        height={Math.abs(marquee.y2 - marquee.y1)}
    />
);

/**
 * A free label (\afll or \aflr): its text beside its point. The point is an
 * editing mark; the text prints. A label with no text shows a placeholder.
 *
 * @param {object} props
 * @param {object} props.label - { id, x, y, text, side }
 * @param {boolean} props.selected
 *
 * @returns {JSX.Element}
 */
export const LabelView = ({ label, selected }) => {
    const left = label.side !== "right";
    const shown = label.text || "label";
    const width = shown.length * CHAR_WIDTH + 8;
    const className = ["label", selected && "label--selected", !label.text && "label--empty"].filter(Boolean).join(" ");
    return (
        <g className={className} transform={`translate(${label.x},${label.y})`} data-label={label.id}>
            <rect className="label-hit" x={left ? -LABEL_GAP - width : -6} y={-13} width={width + LABEL_GAP + 6} height={26} />
            {selected && (
                <rect className="label-mark" x={left ? -LABEL_GAP - width : LABEL_GAP - 4} y={-13} width={width} height={26} rx={3} />
            )}
            <circle className="label-point" r={3} />
            <text className="label-text" x={left ? -LABEL_GAP : LABEL_GAP} textAnchor={left ? "end" : "start"}>{shown}</text>
        </g>
    );
};
