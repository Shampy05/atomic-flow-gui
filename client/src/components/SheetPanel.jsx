import React, { useState } from "react";
import { ATOM_NAMES, keyFor } from "../constants/atoms";
import { Dot, IconCheck, IconCopy } from "./Glyphs";

/** Strip the position wrapper so the index shows just the macro: `(1,-2)*{\afwu {}{}}` → `\afwu {}{}`. */
const macroOf = (entry) => {
    const match = /^\(([^)]*)\)\*\{(.*)\}$/s.exec(entry);
    return match ? { position: match[1], macro: match[2] } : { position: "", macro: entry };
};

/**
 * Right-hand panel: every placed item keyed to its mark on the sheet with the
 * macro it exports, the full LaTeX with its copy state, and clearing the sheet.
 *
 * @param {object} props
 * @param {Array} props.entries - per-item LaTeX entries from latexEntries()
 * @param {string} props.latex - the full exported LaTeX
 * @param {object|null} props.selection - the selected item, { kind, id }
 * @param {function} props.onSelect - receives a selection ({ kind, id }) or null
 * @param {'idle'|'copied'|'stale'|'error'} props.copyState
 * @param {function} props.onCopy - copies the LaTeX
 * @param {function} props.onClear - removes every atom and edge
 *
 * @returns {JSX.Element} SheetPanel
 */
const SheetPanel = ({ entries, latex, selection, onSelect, copyState, onCopy, onClear }) => {
    const [confirmingClear, setConfirmingClear] = useState(false);
    const isEmpty = entries.length === 0;
    const atomCount = entries.filter(entry => entry.kind === "atom").length;
    let atomIndex = 0;

    const status = {
        copied: { text: "Copied", className: "latex__status--copied", icon: <IconCheck width="12" height="12" /> },
        stale: { text: "Changed since last copy", className: "latex__status--stale", icon: <Dot /> },
        error: { text: "Copy failed", className: "latex__status--error", icon: <Dot /> },
    }[copyState];

    return (
        <aside className="panel" aria-label="Flow contents and LaTeX">
            <section className="index" aria-labelledby="index-title">
                <h2 className="section-title" id="index-title">
                    On the sheet{!isEmpty && <span>{entries.length}</span>}
                </h2>
                {isEmpty ? (
                    <p className="index__empty">
                        Nothing placed yet. Each atom you add appears here with a key letter matching its mark on the sheet, and the macro it exports.
                    </p>
                ) : (
                    <ul className="index-list">
                        {entries.map((entry, index) => {
                            const { position, macro } = macroOf(entry.latex);
                            const name = ATOM_NAMES[entry.shapeType] || entry.shapeType;
                            // Key letters count atoms only, matching the marks on the sheet.
                            const key = entry.kind === "atom" ? keyFor(atomIndex++) : "—";
                            const selectable = entry.kind !== "edge";
                            const pressed = !!selection && selection.kind === entry.kind && selection.id === entry.id;
                            const content = (
                                <>
                                    <span className="index-row__key">{key}</span>
                                    <span>
                                        <code className="index-row__macro">{macro}</code>
                                        <span className="index-row__name">{name}{position && <> · at <span className="mono">({position})</span></>}</span>
                                    </span>
                                </>
                            );
                            return (
                                <li key={entry.id || index}>
                                    {selectable ? (
                                        <button
                                            type="button"
                                            className="index-row"
                                            aria-pressed={pressed}
                                            onClick={() => onSelect(pressed ? null : { kind: entry.kind, id: entry.id })}
                                        >
                                            {content}
                                        </button>
                                    ) : (
                                        <div className="index-row index-row--static">{content}</div>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                )}
            </section>

            <section className="latex" aria-labelledby="latex-title">
                <div className="latex__head">
                    <h2 className="section-title" id="latex-title">LaTeX</h2>
                    {status && (
                        <span className={`latex__status ${status.className}`} role="status">
                            {status.icon}{status.text}
                        </span>
                    )}
                </div>
                <pre className="latex__code" tabIndex={0} aria-label="Exported LaTeX">{latex}</pre>
                <button type="button" className="btn btn--primary" onClick={onCopy} disabled={isEmpty}>
                    <IconCopy />Copy LaTeX <kbd>C</kbd>
                </button>
                {copyState === "error" ? (
                    <p className="latex__error">The browser blocked clipboard access. Select the LaTeX above and copy it by hand.</p>
                ) : (
                    <p className="latex__note">Copies the whole <code>\af{"{…}"}</code> block, ready to paste into your document.</p>
                )}

                {confirmingClear ? (
                    <>
                        <p className="clear__question" role="alert">
                            Remove {atomCount === 0 ? "everything on the sheet" : <>all {atomCount} {atomCount === 1 ? "atom" : "atoms"}, their edges, and any frames and labels</>}? You can undo this with <kbd>⌘Z</kbd> or <kbd>Ctrl Z</kbd>.
                        </p>
                        <div className="clear">
                            <button type="button" className="btn" onClick={() => setConfirmingClear(false)} autoFocus>Keep them</button>
                            <button type="button" className="btn btn--danger-solid" onClick={() => { onClear(); setConfirmingClear(false); }}>Clear sheet</button>
                        </div>
                    </>
                ) : (
                    <div className="clear">
                        <button type="button" className="btn btn--danger" onClick={() => setConfirmingClear(true)} disabled={isEmpty}>Clear sheet</button>
                    </div>
                )}
            </section>
        </aside>
    );
};

export default SheetPanel;
