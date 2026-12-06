import React, { useEffect, useRef, useState } from "react";
import { IconFlipVertical, IconGrid, IconKeyboard, IconMinus, IconPlus, Wordmark } from "./Glyphs";

/**
 * Top bar of the editor: product name, a summary of the sheet, grid alignment,
 * vertical inversion, zoom, and the keyboard shortcut reference.
 *
 * @param {object} props
 * @param {number} props.atomCount - number of atoms on the sheet
 * @param {number} props.edgeCount - number of edges on the sheet
 * @param {boolean} props.isEmpty - whether the sheet has any items at all
 * @param {number} props.zoomLevel - current zoom factor (1 = 100%)
 * @param {function} props.onZoomIn
 * @param {function} props.onZoomOut
 * @param {function} props.onResetZoom - fits the sheet or resets zoom to 100%
 * @param {function} props.onSnapToGrid - aligns every placed atom to the nearest grid point
 * @param {function} props.onFlipVertical - flips the selected atom/expansion, or inverts the whole sheet
 *
 * @returns {JSX.Element} Navbar
 */
const Navbar = ({ atomCount, edgeCount, isEmpty, zoomLevel, onZoomIn, onZoomOut, onResetZoom, onSnapToGrid, onFlipVertical }) => {
    const [shortcutsOpen, setShortcutsOpen] = useState(false);
    const shortcutsRef = useRef(null);

    useEffect(() => {
        if (!shortcutsOpen) return undefined;
        const onPointer = (e) => {
            if (shortcutsRef.current && !shortcutsRef.current.contains(e.target)) setShortcutsOpen(false);
        };
        const onKey = (e) => {
            if (e.key === "Escape") setShortcutsOpen(false);
        };
        document.addEventListener("mousedown", onPointer);
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("mousedown", onPointer);
            document.removeEventListener("keydown", onKey);
        };
    }, [shortcutsOpen]);

    const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
    const summary = atomCount === 0 && edgeCount === 0
        ? "Empty sheet"
        : `${plural(atomCount, "atom", "atoms")} · ${plural(edgeCount, "edge", "edges")}`;

    return (
        <header className="topbar">
            <span className="wordmark"><Wordmark />Atomic Builder</span>
            <span className="topbar__summary" aria-live="polite">{summary}</span>
            <span className="topbar__spacer" />
            <div className="topbar__group">
                <button type="button" className="btn" onClick={onSnapToGrid} disabled={atomCount === 0}
                    title="Move every atom to the nearest grid point">
                    <IconGrid />Align to grid
                </button>
                <button type="button" className="btn" onClick={onFlipVertical} disabled={isEmpty}
                    title="Flip the selected atom or invert the whole sheet vertically (V)">
                    <IconFlipVertical />Invert vertically
                </button>
            </div>
            <div className="topbar__group" role="group" aria-label="Zoom">
                <button type="button" className="btn btn--icon" onClick={onZoomOut} aria-label="Zoom out"><IconMinus /></button>
                <button
                    type="button"
                    className="btn zoom-readout"
                    onClick={onResetZoom}
                    aria-live="polite"
                    aria-label={`Zoom ${Math.round(zoomLevel * 100)}%. Fit sheet and reset zoom`}
                    title="Fit sheet and reset zoom (⌘0)"
                >
                    {Math.round(zoomLevel * 100)}%
                </button>
                <button type="button" className="btn btn--icon" onClick={onZoomIn} aria-label="Zoom in"><IconPlus /></button>
            </div>
            <div className="shortcuts" ref={shortcutsRef}>
                <button type="button" className="btn" aria-expanded={shortcutsOpen} aria-controls="shortcuts-panel"
                    onClick={() => setShortcutsOpen(open => !open)}>
                    <IconKeyboard />Shortcuts
                </button>
                {shortcutsOpen && (
                    <div className="shortcuts__panel" id="shortcuts-panel" role="dialog" aria-label="Keyboard shortcuts">
                        <h2>Shortcuts</h2>
                        <dl>
                            <dt><kbd>Drag</kbd></dt><dd>Select items in a box (<kbd>Shift</kbd> to add)</dd>
                            <dt><kbd>Space</kbd> + drag</dt><dd>Pan the sheet (or two-finger scroll)</dd>
                            <dt><kbd>⌘A</kbd></dt><dd>Select all items on the sheet</dd>
                            <dt><kbd>⌘D</kbd></dt><dd>Duplicate the selection</dd>
                            <dt><kbd>⌘0</kbd></dt><dd>Fit sheet and reset zoom</dd>
                            <dt><kbd>Enter</kbd></dt><dd>Add the focused atom to the centre of the view, or edit the selected edge</dd>
                            <dt><kbd>Delete</kbd> <kbd>⌫</kbd></dt><dd>Remove all selected items (and attached edges)</dd>
                            <dt><kbd>←</kbd> <kbd>→</kbd> <kbd>↑</kbd> <kbd>↓</kbd></dt><dd>Move the selection one grid square (<kbd>Shift</kbd> half)</dd>
                            <dt><kbd>Shift</kbd> + drag</dt><dd>Snap an atom to half-squares</dd>
                            <dt><kbd>Alt</kbd> + drag</dt><dd>Move an atom off the grid</dd>
                            <dt><kbd>F</kbd></dt><dd>Arm the frame tool</dd>
                            <dt><kbd>V</kbd></dt><dd>Flip the selected atom/expansion, or invert the sheet vertically</dd>
                            <dt><kbd>⌘Z</kbd> <kbd>⇧⌘Z</kbd></dt><dd>Undo and redo (Ctrl on Windows and Linux)</dd>
                            <dt><kbd>Esc</kbd></dt><dd>Deselect, or cancel a drag</dd>
                            <dt><kbd>C</kbd></dt><dd>Copy the LaTeX</dd>
                        </dl>
                    </div>
                )}
            </div>
        </header>
    );
};

export default Navbar;
