// clean up raw model/API output into LaTeX that's safe to show and render

const UNCLEAR = 'Recognition unclear. Please try drawing with thinner strokes.';
const FAILED = 'Recognition failed. Please redraw.';

const DELIMITERS: Array<[string, string]> = [['$$', '$$'], ['$', '$'], ['\\(', '\\)'], ['\\[', '\\]']];

// true when the text is one of the failure messages rather than LaTeX
export const isRecognitionFailure = (text: string) => text === UNCLEAR || text === FAILED;

// removes one pair of math delimiters ($$…$$, $…$, \(…\), \[…\]) wrapped around the whole text
export function stripMathDelimiters(text: string): string {
    const clean = text.trim();
    for (const [open, close] of DELIMITERS) {
        if (clean.length >= open.length + close.length && clean.startsWith(open) && clean.endsWith(close)) {
            return clean.slice(open.length, clean.length - close.length).trim();
        }
    }
    return clean;
}

export function sanitizeLatex(text: string): string {
    const unfenced = text.trim().replace(/^```(?:latex)?\n?/, '').replace(/```$/, '');
    const clean = stripMathDelimiters(unfenced);

    // a phrase repeating over and over is a model stuck in a loop
    if (clean.length > 50 && /(.{3,})\1{3,}/.test(clean)) return UNCLEAR;
    if (/\\{4,}/.test(clean)) return FAILED;

    // a dangling backslash at the end is an artifact, never valid LaTeX
    return clean.replace(/\s*\\?$/, '').trim();
}
