import React, { useRef, useState } from "react";
import { ATOM_NAMES, keyFor } from "../constants/atoms";
import { Dot, IconCheck, IconCopy, IconSliders } from "./Glyphs";

/** Strip the position wrapper so the index shows just the macro: `(1,-2)*{\afwu {}{}}` → `\afwu {}{}`. */
const macroOf = (entry) => {
    const match = /^\(([^)]*)\)\*\{(.*)\}$/s.exec(entry);
    return match ? { position: match[1], macro: match[2] } : { position: "", macro: entry };
};

const WRAPPER_OPTIONS = [
    { value: "none", label: "\\af (none)" },
    { value: "trim", label: "\\aftrim" },
    { value: "trimabove", label: "\\aftrimabove" },
    { value: "trimbelow", label: "\\aftrimbelow" },
    { value: "lower", label: "\\aflower" },
    { value: "raise", label: "\\afraise" },
];

const SCALE_OPTIONS = [
    { value: 1, label: "100% (0.01pt)" },
    { value: 0.8, label: "80%" },
    { value: 0.6, label: "60%" },
    { value: 1.25, label: "125%" },
];

/**
 * Right-hand panel: every placed item keyed to its mark on the sheet with the
 * macro it exports, the full LaTeX with export options and copy state, and
 * clearing the sheet.
 *
 * @param {object} props
 * @param {Array} props.entries - per-item LaTeX entries from latexEntries()
 * @param {string} props.latex - the full exported LaTeX
 * @param {Array<{kind:string, id:string}>} props.selection - the selected items
 * @param {function} props.onSelect - receives the next selection array
 * @param {function} [props.onEditItem] - opens the properties dialog for an edge or mark
 * @param {'idle'|'copied'|'stale'|'error'} props.copyState
 * @param {function} props.onCopy - copies the LaTeX
 * @param {function} props.onClear - removes every atom, edge and mark
 * @param {function} props.onExportJson - downloads the sheet as a .json file
 * @param {function} props.onImportJson - receives a chosen .json File to load
 * @param {string|null} [props.importError] - validation message when an opened file fails
 * @param {object} props.exportOptions - { normalizeOrigin, wrapper, scale }
 * @param {function} props.onChangeExportOptions - receives partial exportOptions updates
 * @param {{ needsArc: boolean }} props.requirements - preamble hints for the current sheet
 *
 * @returns {JSX.Element} SheetPanel
 */
const SheetPanel = ({
    entries, latex, selection, onSelect, onEditItem, copyState, onCopy, onClear,
    onExportJson, onImportJson, importError,
    exportOptions, onChangeExportOptions, requirements,
}) => {
    const [confirmingClear, setConfirmingClear] = useState(false);
    const [optionsOpen, setOptionsOpen] = useState(false);
    const fileInputRef = useRef(null);
    const isEmpty = entries.length === 0;
    const atomCount = entries.filter(entry => entry.kind === "atom").length;
    let atomIndex = 0;

    const hasCustomOptions = exportOptions.normalizeOrigin
        || exportOptions.wrapper !== "none"
        || exportOptions.scale !== 1;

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
                            const pressed = selection.some(item => item.kind === entry.kind && item.id === entry.id);
                            const toggleRow = (e) => {
                                if (e.shiftKey || e.metaKey || e.ctrlKey) {
                                    onSelect(pressed
                                        ? selection.filter(item => !(item.kind === entry.kind && item.id === entry.id))
                                        : [...selection, { kind: entry.kind, id: entry.id }]);
                                } else {
                                    onSelect(pressed && selection.length === 1 ? [] : [{ kind: entry.kind, id: entry.id }]);
                                }
                            };
                            const editRow = () => {
                                if (onEditItem && entry.kind !== "atom") onEditItem(entry);
                            };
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
                                    <button
                                        type="button"
                                        className="index-row"
                                        aria-pressed={pressed}
                                        onClick={toggleRow}
                                        onDoubleClick={editRow}
                                    >
                                        {content}
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </section>

            <section className="latex" aria-labelledby="latex-title">
                <div className="latex__head">
                    <h2 className="section-title" id="latex-title">LaTeX</h2>
                    <div className="latex__head-actions">
                        {status && (
                            <span className={`latex__status ${status.className}`} role="status">
                                {status.icon}{status.text}
                            </span>
                        )}
                        <button
                            type="button"
                            className="btn btn--compact"
                            aria-expanded={optionsOpen}
                            aria-controls="latex-options-panel"
                            onClick={() => setOptionsOpen(open => !open)}
                            title="Export wrappers, origin and scaling"
                        >
                            <IconSliders />
                            {hasCustomOptions ? "Options •" : "Options"}
                        </button>
                    </div>
                </div>
                {optionsOpen && (
                    <div className="latex-options" id="latex-options-panel">
                        <label className="check-option">
                            <input
                                type="checkbox"
                                checked={exportOptions.normalizeOrigin}
                                onChange={(e) => onChangeExportOptions({ normalizeOrigin: e.target.checked })}
                            />
                            <span>Normalise origin to <code>(0,0)</code></span>
                        </label>
                        <div className="latex-options__grid">
                            <label className="field">
                                <span className="field__label">Wrapper</span>
                                <select
                                    value={exportOptions.wrapper}
                                    onChange={(e) => onChangeExportOptions({ wrapper: e.target.value })}
                                >
                                    {WRAPPER_OPTIONS.map(opt => (
                                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                                    ))}
                                </select>
                            </label>
                            <label className="field">
                                <span className="field__label">Scale</span>
                                <select
                                    value={exportOptions.scale}
                                    onChange={(e) => onChangeExportOptions({ scale: Number(e.target.value) })}
                                >
                                    {SCALE_OPTIONS.map(opt => (
                                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                                    ))}
                                </select>
                            </label>
                        </div>
                        <p className="latex-options__preamble">
                            Preamble: <code>\usepackage{"{virginialake}"}</code>
                            {requirements.needsArc && <>{" "}<code>\xyoption{"{arc}"}</code></>}
                            <br />
                            Beamer: <code>\begin{"{frame}"}[fragile]</code>
                        </p>
                    </div>
                )}
                <pre className="latex__code" tabIndex={0} aria-label="Exported LaTeX">{latex}</pre>
                <button type="button" className="btn btn--primary" onClick={onCopy} disabled={isEmpty}>
                    <IconCopy />Copy LaTeX <kbd>C</kbd>
                </button>
                {copyState === "error" ? (
                    <p className="latex__error">The browser blocked clipboard access. Select the LaTeX above and copy it by hand.</p>
                ) : requirements.needsArc ? (
                    <p className="latex__hint" role="note">Dotted arcs require <code>\xyoption{"{arc}"}</code> in your preamble.</p>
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
                    <>
                        <div className="sheet-file">
                            <button type="button" className="btn" onClick={onExportJson} disabled={isEmpty}>
                                Save JSON
                            </button>
                            <button
                                type="button"
                                className="btn"
                                onClick={() => fileInputRef.current && fileInputRef.current.click()}
                            >
                                Open JSON
                            </button>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept=".json,application/json"
                                hidden
                                onChange={(e) => {
                                    const file = e.target.files && e.target.files[0];
                                    if (file && onImportJson) onImportJson(file);
                                    e.target.value = "";
                                }}
                            />
                        </div>
                        {importError && <p className="latex__error" role="alert">{importError}</p>}
                        <div className="clear">
                            <button type="button" className="btn btn--danger" onClick={() => setConfirmingClear(true)} disabled={isEmpty}>Clear sheet</button>
                        </div>
                    </>
                )}
            </section>
        </aside>
    );
};

export default SheetPanel;
