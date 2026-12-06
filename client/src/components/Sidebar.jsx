import React from "react";
import DraggableSVG from "./DraggableSVG";
import { ATOMS } from "../constants/atoms";

/**
 * The atom palette: every atom drawn in chalk with the macro it exports to.
 *
 * @param {object} props
 * @param {function} props.setDraggedId - Function to set the ID of the dragged SVG.
 * @param {function} props.setMovingSVG - Function to set the ID of the moving SVG.
 * @param {boolean} props.isDrawing - Whether an edge is currently being drawn.
 * @param {function} props.onPlace - Places an atom at the centre of the sheet.
 *
 * @returns {JSX.Element} Sidebar
 */
const Sidebar = ({ setDraggedId, setMovingSVG, isDrawing, onPlace }) => (
    <nav className="rail" aria-label="Atoms">
        <h2 className="section-title">Atoms</h2>
        <ul className="atom-list">
            {ATOMS.map(atom => (
                <li key={atom.id}>
                    <DraggableSVG
                        atom={atom}
                        setDraggedId={setDraggedId}
                        setMovingSVG={setMovingSVG}
                        isDrawing={isDrawing}
                        onPlace={onPlace}
                    />
                </li>
            ))}
        </ul>
        <p className="rail__hint">Drag an atom onto the sheet, or focus it and press Enter.</p>
    </nav>
);

export default Sidebar;
