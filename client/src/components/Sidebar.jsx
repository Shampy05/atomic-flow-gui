import React from "react";
import DraggableSVG from "./DraggableSVG";
import { AtomGlyph } from "./Glyphs";
import { ATOMS, MARKS } from "../constants/atoms";

const DRAW_TOOLS = new Set(["frame", "frameShaded", "expansionDown", "expansionUp"]);

/**
 * The palette: every atom drawn in chalk with the macro it exports to, then
 * structural marks, frames, expansions and labels. Point items are dragged
 * onto the sheet (or placed at its centre with Enter); draw tools arm a
 * drag-to-draw gesture on the sheet.
 *
 * @param {object} props
 * @param {function} props.onPlace - Places an atom or mark at the centre of the view.
 * @param {string|null} props.tool - the armed drawing tool, if any
 * @param {function} props.onTool - arms a drawing tool by id, or disarms with null
 *
 * @returns {JSX.Element} Sidebar
 */
const Sidebar = ({ onPlace, tool, onTool }) => (
    <nav className="rail" aria-label="Atoms">
        <h2 className="section-title">Atoms</h2>
        <ul className="atom-list">
            {ATOMS.map(atom => (
                <li key={atom.id}>
                    <DraggableSVG atom={atom} onPlace={onPlace} />
                </li>
            ))}
        </ul>
        <h2 className="section-title">Ends, frames and labels</h2>
        <ul className="atom-list">
            {MARKS.map(mark => (
                <li key={mark.id}>
                    {!DRAW_TOOLS.has(mark.id) ? (
                        <DraggableSVG atom={mark} onPlace={onPlace} />
                    ) : (
                        <button
                            type="button"
                            className="atom-row"
                            aria-pressed={tool === mark.id}
                            onClick={() => onTool(tool === mark.id ? null : mark.id)}
                            aria-label={`${mark.name}, ${mark.macro}. Press to draw one by dragging on the sheet`}
                        >
                            <span className="atom-row__glyph"><AtomGlyph type={mark.id} /></span>
                            <span>
                                <span className="atom-row__name">{mark.name}</span>
                                <code className="atom-row__macro">{tool === mark.id ? "drag on the sheet" : mark.macro}</code>
                            </span>
                        </button>
                    )}
                </li>
            ))}
        </ul>
        <p className="rail__hint">Drag an atom onto the sheet, or focus it and press Enter. Press F for a frame, V to invert.</p>
    </nav>
);

export default Sidebar;
