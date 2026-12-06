import React from "react";
import { GRID } from "../../graph/geometry";

/**
 * The grid, in world units, covering the visible part of the sheet. Lines
 * keep a one-pixel width at any zoom; axis numbers stay on screen when the
 * origin is panned out of view.
 *
 * @param {object} props
 * @param {{x:number, y:number, width:number, height:number}} props.view - visible world rectangle
 * @param {number} props.zoom
 * @param {boolean} props.showLabels
 *
 * @returns {JSX.Element}
 */
const GridLayer = ({ view, zoom, showLabels }) => {
    if (!view.width || !view.height) return null;

    const px = 1 / zoom;
    const fontSize = 10 * px;
    const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
    const labelY = clamp(14 * px, view.y + 14 * px, view.y + view.height - 4 * px);
    const labelX = clamp(4 * px, view.x + 4 * px, view.x + view.width - 24 * px);

    const elements = [];
    const x0 = Math.ceil(view.x / GRID);
    const x1 = Math.floor((view.x + view.width) / GRID);
    for (let k = x0; k <= x1; k++) {
        const x = k * GRID;
        elements.push(<line key={`v${k}`} className={k === 0 ? "axis" : undefined} x1={x} y1={view.y} x2={x} y2={view.y + view.height} />);
        if (k !== 0 && showLabels) {
            elements.push(<text key={`vx${k}`} x={x + 4 * px} y={labelY} style={{ fontSize }}>{k}</text>);
        }
    }

    const y0 = Math.ceil(view.y / GRID);
    const y1 = Math.floor((view.y + view.height) / GRID);
    for (let k = y0; k <= y1; k++) {
        const y = k * GRID;
        elements.push(<line key={`h${k}`} className={k === 0 ? "axis" : undefined} x1={view.x} y1={y} x2={view.x + view.width} y2={y} />);
        if (k !== 0 && showLabels) {
            elements.push(<text key={`hy${k}`} x={labelX} y={y - 4 * px} style={{ fontSize }}>{-k}</text>);
        }
    }

    return <g className="sheet-grid" aria-hidden="true">{elements}</g>;
};

export default GridLayer;
