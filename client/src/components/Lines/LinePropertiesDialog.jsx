import React, { useEffect, useRef, useState } from "react";
import { Dialog } from "@mui/material";
import { DVIPS_COLOR_NAMES, isValidLatexColor, resolveLatexColor } from "../../constants";
import { DEFAULT_HANDLES, STRAIGHT_TOLERANCE } from "../../graph/geometry";

/** Quick ink swatches matching the Virginia Lake manual's primary inks + white leg mask. */
export const INKS = [
    { value: "black", label: "Black", swatch: "#141414" },
    { value: "red", label: "Red", swatch: "#ff0000" },
    { value: "green", label: "Green", swatch: "#00a000" },
    { value: "blue", label: "Blue", swatch: "#0000ff" },
    { value: "yellow", label: "Yellow", swatch: "#ffff00" },
    { value: "white", label: "White (mask)", swatch: "#ffffff" },
];

const QUICK_INK_KEYS = new Set(INKS.map(i => i.value));

/**
 * Dialog for an edge's properties: its labels on either side, its ink (quick
 * swatches or any Xy-pic/dvips colour name), line style (single, double, or
 * dotted \ellipse_{.} arc), and vertical segment label placement (\afvd/\afvu).
 *
 * @param {Object} props
 * @param {boolean} props.isOpen - Whether the dialog is open
 * @param {function} props.onClose - Callback for when the dialog is closed
 * @param {function} props.onSave - Callback with (color, leftText, rightText, lineType, labelPosition, straighten)
 * @param {Object} [props.initial] - The edge's current { color, leftText, rightText, style, labelPosition, h1, h2 }
 * @param {boolean} [props.isNew] - Whether the edge was just drawn
 *
 * @returns {JSX.Element} LinePropertiesDialog
 */
function LinePropertiesDialog({ isOpen, onClose, onSave, initial, isNew = true }) {
    const [color, setColor] = useState('black');
    const [customColor, setCustomColor] = useState('');
    const [leftText, setLeftText] = useState('');
    const [rightText, setRightText] = useState('');
    const [lineType, setLineType] = useState('single');
    const [labelPosition, setLabelPosition] = useState('auto');
    const [straighten, setStraighten] = useState(false);
    const firstField = useRef(null);

    const isBent = !!(initial && (
        (initial.h1 && (Math.abs(initial.h1.n) > STRAIGHT_TOLERANCE || Math.abs(initial.h1.t - DEFAULT_HANDLES.h1.t) > 0.01))
        || (initial.h2 && (Math.abs(initial.h2.n) > STRAIGHT_TOLERANCE || Math.abs(initial.h2.t - DEFAULT_HANDLES.h2.t) > 0.01))
    ));

    // Start from the edge's current properties each time the dialog opens.
    useEffect(() => {
        if (isOpen) {
            const rawColor = (initial && initial.color) || 'black';
            const lower = rawColor.toLowerCase();
            if (QUICK_INK_KEYS.has(lower)) {
                setColor(lower);
                setCustomColor('');
            } else {
                setColor('custom');
                setCustomColor(resolveLatexColor(rawColor).latex);
            }
            setLeftText((initial && initial.leftText) || '');
            setRightText((initial && initial.rightText) || '');
            setLineType((initial && initial.style) || 'single');
            setLabelPosition((initial && initial.labelPosition) || 'auto');
            setStraighten(false);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    const trimmedCustom = customColor.trim();
    const customInvalid = color === 'custom' && trimmedCustom !== '' && !isValidLatexColor(trimmedCustom);
    const customPreview = color === 'custom' && trimmedCustom !== '' && !customInvalid
        ? resolveLatexColor(trimmedCustom)
        : null;

    const handleSubmit = (event) => {
        event.preventDefault();
        if (customInvalid) return;
        const resolvedColor = color === 'custom'
            ? (trimmedCustom ? resolveLatexColor(trimmedCustom).latex : 'black')
            : color;
        onSave(resolvedColor, leftText, rightText, lineType, labelPosition, straighten);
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
                <p className="edge-dialog__intro">Multi-character labels like <code>{"\\bar a"}</code> are braced automatically on export.</p>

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
                        <label className="choice">
                            <input type="radio" name="edge-ink" value="custom" checked={color === 'custom'} onChange={() => setColor('custom')} />
                            <span>dvips / custom</span>
                        </label>
                    </div>
                    {color === 'custom' && (
                        <div className="custom-color-row">
                            <label className="field">
                                <span className="field__label">Xy-pic / dvips colour name</span>
                                <span className="custom-color-input">
                                    <i
                                        className="swatch"
                                        style={{ background: customPreview ? customPreview.swatch : "transparent" }}
                                        aria-hidden="true"
                                    />
                                    <input
                                        list="dvips-colors"
                                        value={customColor}
                                        onChange={(e) => setCustomColor(e.target.value)}
                                        placeholder="e.g. Periwinkle"
                                        autoComplete="off"
                                        spellCheck="false"
                                    />
                                </span>
                                <datalist id="dvips-colors">
                                    {DVIPS_COLOR_NAMES.map(name => <option key={name} value={name} />)}
                                </datalist>
                            </label>
                            {customInvalid && <p className="latex__error">Use letters and digits only (e.g. Periwinkle).</p>}
                        </div>
                    )}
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
                        <label className="choice">
                            <input type="radio" name="edge-line" value="dotted" checked={lineType === 'dotted'} onChange={() => setLineType('dotted')} />
                            <span>Dotted arc</span>
                        </label>
                    </div>
                </fieldset>

                {lineType !== 'dotted' && (
                    <fieldset className="fieldset">
                        <legend>Vertical label position</legend>
                        <div className="choices">
                            <label className="choice">
                                <input type="radio" name="edge-label-pos" value="auto" checked={labelPosition === 'auto'} onChange={() => setLabelPosition('auto')} />
                                <span>Auto</span>
                            </label>
                            <label className="choice">
                                <input type="radio" name="edge-label-pos" value="top" checked={labelPosition === 'top'} onChange={() => setLabelPosition('top')} />
                                <span>Top <code>\afvd</code></span>
                            </label>
                            <label className="choice">
                                <input type="radio" name="edge-label-pos" value="bottom" checked={labelPosition === 'bottom'} onChange={() => setLabelPosition('bottom')} />
                                <span>Bottom <code>\afvu</code></span>
                            </label>
                        </div>
                    </fieldset>
                )}

                {isBent && lineType !== 'dotted' && (
                    <label className="check-option">
                        <input type="checkbox" checked={straighten} onChange={(e) => setStraighten(e.target.checked)} />
                        <span>Straighten curve (reset control handles)</span>
                    </label>
                )}

                <div className="dialog-actions">
                    <button type="button" className="btn" onClick={onClose}>{isNew ? "Keep defaults" : "Cancel"}</button>
                    <button type="submit" className="btn btn--primary" disabled={customInvalid}>Save edge</button>
                </div>
            </form>
        </Dialog>
    );
}

export default LinePropertiesDialog;
