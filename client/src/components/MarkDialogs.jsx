import React, { useEffect, useRef, useState } from "react";
import { Dialog } from "@mui/material";

/**
 * Dialog for a free label: its text and which side of its point it sits on
 * (\afll puts it on the left, \aflr on the right). A new label is only added
 * when saved, so cancelling leaves nothing behind.
 *
 * @param {Object} props
 * @param {boolean} props.isOpen
 * @param {function} props.onClose
 * @param {function} props.onSave - receives (text, side)
 * @param {Object} [props.initial] - the label's current { text, side }
 * @param {boolean} [props.isNew] - whether the label is being placed
 *
 * @returns {JSX.Element} LabelDialog
 */
export const LabelDialog = ({ isOpen, onClose, onSave, initial, isNew = true }) => {
    const [text, setText] = useState("");
    const [side, setSide] = useState("left");
    const firstField = useRef(null);

    useEffect(() => {
        if (isOpen) {
            setText((initial && initial.text) || "");
            setSide((initial && initial.side) || "left");
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    const handleSubmit = (event) => {
        event.preventDefault();
        onSave(text, side);
        onClose();
    };

    return (
        <Dialog
            open={isOpen}
            onClose={onClose}
            PaperProps={{ className: "edge-dialog", elevation: 0 }}
            TransitionProps={{ onEntered: () => firstField.current && firstField.current.focus() }}
            aria-labelledby="label-dialog-title"
        >
            <form onSubmit={handleSubmit}>
                <h2 id="label-dialog-title">Label</h2>
                <p className="edge-dialog__intro">The text goes into <code>\afll</code> or <code>\aflr</code> exactly as typed, in math mode, for example <code>{"\\bar a"}</code>. A label with no text isn't exported.</p>

                <label className="field">
                    <span className="field__label">Text</span>
                    <input ref={firstField} value={text} onChange={(e) => setText(e.target.value)} placeholder="none" autoComplete="off" spellCheck="false" />
                </label>

                <fieldset className="fieldset">
                    <legend>Side of the point</legend>
                    <div className="choices">
                        <label className="choice">
                            <input type="radio" name="label-side" value="left" checked={side === "left"} onChange={() => setSide("left")} />
                            <span>Left <code>\afll</code></span>
                        </label>
                        <label className="choice">
                            <input type="radio" name="label-side" value="right" checked={side === "right"} onChange={() => setSide("right")} />
                            <span>Right <code>\aflr</code></span>
                        </label>
                    </div>
                </fieldset>

                <div className="dialog-actions">
                    <button type="button" className="btn" onClick={onClose}>Cancel</button>
                    <button type="submit" className="btn btn--primary">{isNew ? "Add label" : "Save label"}</button>
                </div>
            </form>
        </Dialog>
    );
};

/**
 * Dialog for a frame: outline only (\affr) or with a shaded background
 * (\affrb). Its size and position are set by dragging on the sheet.
 *
 * @param {Object} props
 * @param {boolean} props.isOpen
 * @param {function} props.onClose
 * @param {function} props.onSave - receives (background)
 * @param {Object} [props.initial] - the frame's current { background }
 *
 * @returns {JSX.Element} FrameDialog
 */
export const FrameDialog = ({ isOpen, onClose, onSave, initial }) => {
    const [background, setBackground] = useState(false);
    const firstField = useRef(null);

    useEffect(() => {
        if (isOpen) setBackground(!!(initial && initial.background));
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    const handleSubmit = (event) => {
        event.preventDefault();
        onSave(background);
        onClose();
    };

    return (
        <Dialog
            open={isOpen}
            onClose={onClose}
            PaperProps={{ className: "edge-dialog", elevation: 0 }}
            TransitionProps={{ onEntered: () => firstField.current && firstField.current.focus() }}
            aria-labelledby="frame-dialog-title"
        >
            <form onSubmit={handleSubmit}>
                <h2 id="frame-dialog-title">Frame</h2>
                <p className="edge-dialog__intro">Drag the frame's border to move it and its corners to resize it.</p>

                <fieldset className="fieldset">
                    <legend>Fill</legend>
                    <div className="choices">
                        <label className="choice">
                            <input ref={firstField} type="radio" name="frame-fill" value="outline" checked={!background} onChange={() => setBackground(false)} />
                            <span>Outline <code>\affr</code></span>
                        </label>
                        <label className="choice">
                            <input type="radio" name="frame-fill" value="shaded" checked={background} onChange={() => setBackground(true)} />
                            <span>Shaded <code>\affrb</code></span>
                        </label>
                    </div>
                </fieldset>

                <div className="dialog-actions">
                    <button type="button" className="btn" onClick={onClose}>Cancel</button>
                    <button type="submit" className="btn btn--primary">Save frame</button>
                </div>
            </form>
        </Dialog>
    );
};

/**
 * Dialog for an expansion triangle: downward (\afexpd, apex at top) or
 * upward (\afexpu, apex at bottom), plus an option to re-centre the apex.
 *
 * @param {Object} props
 * @param {boolean} props.isOpen
 * @param {function} props.onClose
 * @param {function} props.onSave - receives ({ direction, centreApex })
 * @param {Object} [props.initial] - the expansion's current { direction }
 *
 * @returns {JSX.Element} ExpansionDialog
 */
export const ExpansionDialog = ({ isOpen, onClose, onSave, initial }) => {
    const [direction, setDirection] = useState("down");
    const [centreApex, setCentreApex] = useState(false);
    const firstField = useRef(null);

    useEffect(() => {
        if (isOpen) {
            setDirection((initial && initial.direction === "up") ? "up" : "down");
            setCentreApex(false);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    const handleSubmit = (event) => {
        event.preventDefault();
        onSave({ direction, centreApex });
        onClose();
    };

    return (
        <Dialog
            open={isOpen}
            onClose={onClose}
            PaperProps={{ className: "edge-dialog", elevation: 0 }}
            TransitionProps={{ onEntered: () => firstField.current && firstField.current.focus() }}
            aria-labelledby="expansion-dialog-title"
        >
            <form onSubmit={handleSubmit}>
                <h2 id="expansion-dialog-title">Expansion</h2>
                <p className="edge-dialog__intro">Drag the corners to resize, and the round handle to slide the apex horizontally.</p>

                <fieldset className="fieldset">
                    <legend>Direction</legend>
                    <div className="choices">
                        <label className="choice">
                            <input ref={firstField} type="radio" name="expansion-dir" value="down" checked={direction === "down"} onChange={() => setDirection("down")} />
                            <span>Downward <code>\afexpd</code></span>
                        </label>
                        <label className="choice">
                            <input type="radio" name="expansion-dir" value="up" checked={direction === "up"} onChange={() => setDirection("up")} />
                            <span>Upward <code>\afexpu</code></span>
                        </label>
                    </div>
                </fieldset>

                <label className="check-option">
                    <input type="checkbox" checked={centreApex} onChange={(e) => setCentreApex(e.target.checked)} />
                    <span>Centre apex over base</span>
                </label>

                <div className="dialog-actions">
                    <button type="button" className="btn" onClick={onClose}>Cancel</button>
                    <button type="submit" className="btn btn--primary">Save expansion</button>
                </div>
            </form>
        </Dialog>
    );
};
