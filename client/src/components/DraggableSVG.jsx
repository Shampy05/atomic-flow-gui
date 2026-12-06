import { useDrag } from "react-dnd";
import React from "react";
import { AtomGlyph } from "./Glyphs";

/**
 * One atom in the palette. It can be dragged onto the sheet, or activated with
 * a click or Enter to place it at the centre of the view.
 *
 * @param {object} props
 * @param {object} props.atom - palette entry ({ id, name, macro })
 * @param {function} props.onPlace - Places the atom without dragging.
 *
 * @returns {JSX.Element} DraggableSVG
 */
const DraggableSVG = ({ atom, onPlace }) => {
    const [{ isDragging }, drag, preview] = useDrag(() => ({
        type: "svg",
        item: { id: atom.id },
        collect: (monitor) => ({
            isDragging: !!monitor.isDragging(),
        }),
    }));

    return (
        <button
            type="button"
            ref={drag}
            className="atom-row"
            style={{ opacity: isDragging ? 0.5 : 1 }}
            onClick={() => onPlace(atom.id)}
            aria-label={`${atom.name}, ${atom.macro}. Press Enter to add to the sheet`}
        >
            <span className="atom-row__glyph" ref={preview}><AtomGlyph type={atom.id} /></span>
            <span>
                <span className="atom-row__name">{atom.name}</span>
                <code className="atom-row__macro">{atom.macro}</code>
            </span>
        </button>
    );
};

export default DraggableSVG;
