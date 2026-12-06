import React, { useMemo } from 'react';

/**
 * The sheet's coordinate grid. Lines fall every `step` pixels from the
 * centre of the sheet, which is the origin of the exported coordinates; the
 * two axes are drawn slightly stronger and numbered.
 *
 * @param {object} props
 * @param {number} props.width
 * @param {number} props.height
 * @param {number} props.zoomLevel
 * @param {number} props.step
 * @param {boolean} props.showLabels - number the axes (hidden under the empty-state card)
 *
 * @returns {JSX.Element} Grid
 */
const Grid = ({ width, height, zoomLevel, step, showLabels = true }) => {
    const grid = useMemo(() => {
        const elements = [];
        if (!width || !height) return elements;

        const cx = width / 2;
        const cy = height / 2;

        for (let k = Math.ceil(-cx / step); cx + k * step <= width; k++) {
            const x = Math.round(cx + k * step) + 0.5;
            elements.push(<line x1={x} y1={0} x2={x} y2={height} className={k === 0 ? "axis" : undefined} key={`v${k}`} />);
            if (k !== 0 && showLabels) {
                elements.push(<text className="noselect" x={x + 4} y={cy + 14} key={`vx${k}`}>{k}</text>);
            }
        }

        for (let k = Math.ceil(-cy / step); cy + k * step <= height; k++) {
            const y = Math.round(cy + k * step) + 0.5;
            elements.push(<line x1={0} y1={y} x2={width} y2={y} className={k === 0 ? "axis" : undefined} key={`h${k}`} />);
            if (k !== 0 && showLabels) {
                elements.push(<text className="noselect" x={cx + 4} y={y - 4} key={`hy${k}`}>{-k}</text>);
            }
        }

        return elements;
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [width, height, zoomLevel, step, showLabels]);

    return (
        <svg className="sheet-grid" width={width} height={height} aria-hidden="true" style={{ position: "absolute", inset: 0 }}>
            {grid}
        </svg>
    );
}

export default Grid;
