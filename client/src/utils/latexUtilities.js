import { resolveLatexColor, DEFAULT_COLOR } from "../constants";

/**
 * @function getLineDetails
 * This function returns the details of the line. The details include the label,
 * color, curvature, and line type. The label is the text that appears on the
 * line. The color is the color of the line. The curvature is the curvature of
 * the line. The line type is the type of the line.
 * 
 * @param {Object} line - line object
 * 
 * @returns {Object} The details of the line.
 */
export const getLineDetails = (line) => {
    const label = getLineLabels(line);
    let color = "";

    const rawColor = (line.color || "").trim();
    if (rawColor && rawColor.toLowerCase() !== DEFAULT_COLOR) {
        const resolved = resolveLatexColor(rawColor);
        if (resolved.latex !== "Black") {
            color = `{${resolved.latex}}`;
        }
    }

    const curvature = line.curvature ? line.curvature : "straight";

    return { label, color, curvature, lineType: line.type };
}

/**
 * @function getLineLabels
 * This function returns the labels of the line. The labels include the left
 * label and the right label. The left label is the text that appears on the
 * left side of the line. The right label is the text that appears on the right
 * side of the line.
 * 
 * @param {Object} line - line object
 * 
 * @returns {string} The labels of the line.
 */
export const getLineLabels = (line) => `${labelArg(line.leftText)}${labelArg(line.rightText)}`;

/**
 * Checks whether `text` is already wrapped in a single outer pair of matching
 * braces (`{...}`), so typing `{\bar a}` doesn't get double-braced.
 */
const isSingleBraced = (text) => {
    if (!text.startsWith("{") || !text.endsWith("}")) return false;
    let depth = 0;
    for (let i = 0; i < text.length; i++) {
        if (text[i] === "{") depth++;
        else if (text[i] === "}") depth--;
        if (depth === 0 && i < text.length - 1) return false;
    }
    return depth === 0;
};

/**
 * @function labelArg
 * One label as a macro argument. A single letter or digit goes in bare, as in
 * the manual (\\afwu ab); anything longer is braced, since TeX would otherwise
 * read only its first token (\\bar a must be {\\bar a}). Already-braced values
 * are kept as is; no text is {}.
 *
 * @param {string} [text]
 *
 * @returns {string}
 */
export const labelArg = (text) => {
    const trimmed = (text || "").trim();
    if (!trimmed) return "{}";
    if (/^[A-Za-z0-9]$/.test(trimmed) || isSingleBraced(trimmed)) return trimmed;
    return `{${trimmed}}`;
};

/**
 * @function adjustLatexCommandForLineType
 * This function adjusts the LaTeX command for the line type. If the line type
 * is double, it capitalises the letter after "af" (\afwu → \afWu,
 * \afcdd → \afCdd), whether or not the command starts with a backslash.
 *
 * @param {string} command - LaTeX command, with or without leading backslash
 * @param {string} lineType - line type
 *
 * @returns {string} The adjusted LaTeX command.
 */
export const adjustLatexCommandForLineType = (command, lineType) => {
    if (lineType === 'double') {
        return command.replace(/^(\\*af)([a-z])/, (match, prefix, letter) => prefix + letter.toUpperCase());
    }
    return command;
}

/**
 * @function doesLineConnectToSVG
 * This function returns whether the line connects to the SVG. If the line
 * connects to the SVG, it returns true; otherwise, it returns false.
 * 
 * @param {Object} line - line object
 * @param {Object} SVG - SVG object
 * 
 * @returns {boolean} Whether the line connects to the SVG.
 */
export const doesLineConnectToSVG = (line, SVG) => {
    return (line.startNode && line.startNode.svgId === SVG.id) || (line.endNode && line.endNode.svgId === SVG.id);
}