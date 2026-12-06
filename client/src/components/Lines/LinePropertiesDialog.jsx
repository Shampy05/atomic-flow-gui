import React, { useEffect, useRef, useState } from "react";
import { Dialog } from "@mui/material";

/** The edge inks the LaTeX export understands, with the colour each prints in. */
const INKS = [
    { value: "black", label: "Black", swatch: "#141414" },
    { value: "yellow", label: "Yellow", swatch: "#ffff00" },
    { value: "red", label: "Red", swatch: "#ff0000" },
    { value: "green", label: "Green", swatch: "#00a000" },
];

/**
 * Dialog for the properties of the edge just drawn: its labels on either side,
 * its ink, and whether it is a single or double line. The dialog opens on
 * every new edge, so a modal is kept here: the edge is incomplete until its
 * properties are set.
 *
 * @param {Object} props
 * @param {boolean} props.isOpen - Whether the dialog is open
 * @param {function} props.onClose - Callback for when the dialog is closed
 * @param {function} props.onSave - Callback with (color, leftText, rightText, lineType)
 *
 * @returns {JSX.Element} LinePropertiesDialog
 */
function LinePropertiesDialog({ isOpen, onClose, onSave }) {
    const [color, setColor] = useState('black');
    const [leftText, setLeftText] = useState('');
    const [rightText, setRightText] = useState('');
    const [lineType, setLineType] = useState('single');
    const firstField = useRef(null);

    // Each new edge starts from the defaults.
    useEffect(() => {
        if (isOpen) {
            setColor('black');
            setLeftText('');
            setRightText('');
            setLineType('single');
        }
    }, [isOpen]);

    const handleSubmit = (event) => {
        event.preventDefault();
        onSave(color, leftText, rightText, lineType);
        onClose();
    };

    return (
        <Dialog
            open={isOpen}
            onClose={onClose}
            PaperProps={{ className: "edge-dialog", elevation: 0 }}
            TransitionProps={{ onEntered: () => firstField.current && firstField.current.focus() }}
            aria-labelledby="edge-dialog-title"
        >
            <form onSubmit={handleSubmit}>
                <h2 id="edge-dialog-title">Edge properties</h2>
                <p className="edge-dialog__intro">Labels go into the macro exactly as typed. Wrap anything longer than one character in braces, for example <code>{"{\\bar a}"}</code>.</p>

                <div className="field-pair">
                    <label className="field">
                        <span className="field__label">Left label</span>
                        <input ref={firstField} value={leftText} onChange={(e) => setLeftText(e.target.value)} placeholder="none" autoComplete="off" spellCheck="false" />
                    </label>
                    <label className="field">
                        <span className="field__label">Right label</span>
                        <input value={rightText} onChange={(e) => setRightText(e.target.value)} placeholder="none" autoComplete="off" spellCheck="false" />
                    </label>
                </div>

                <fieldset className="fieldset">
                    <legend>Ink</legend>
                    <div className="choices">
                        {INKS.map(ink => (
                            <label className="choice" key={ink.value}>
                                <input type="radio" name="edge-ink" value={ink.value} checked={color === ink.value} onChange={() => setColor(ink.value)} />
                                <span><i className="swatch" style={{ background: ink.swatch }} />{ink.label}</span>
                            </label>
                        ))}
                    </div>
                </fieldset>

                <fieldset className="fieldset">
                    <legend>Line</legend>
                    <div className="choices">
                        <label className="choice">
                            <input type="radio" name="edge-line" value="single" checked={lineType === 'single'} onChange={() => setLineType('single')} />
                            <span>Single</span>
                        </label>
                        <label className="choice">
                            <input type="radio" name="edge-line" value="double" checked={lineType === 'double'} onChange={() => setLineType('double')} />
                            <span>Double</span>
                        </label>
                    </div>
                </fieldset>

                <div className="dialog-actions">
                    <button type="button" className="btn" onClick={onClose}>Keep defaults</button>
                    <button type="submit" className="btn btn--primary">Save edge</button>
                </div>
            </form>
        </Dialog>
    );
}

export default LinePropertiesDialog;
