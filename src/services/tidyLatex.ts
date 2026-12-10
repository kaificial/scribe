// the local model writes LaTeX the way its training labels (MathWriting) do: function names
// without their backslash, `lim_{x\rightarrow0}sin(x)`, and arrows spelled out. that renders as
// italic letters, so this turns it into the LaTeX a person would write: `\lim_{x\to0}\sin(x)`

// longest first, so `sinh` wins over `sin` and `arcsin` over both
const FUNCTIONS = [
    'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh', 'coth',
    'sin', 'cos', 'tan', 'cot', 'sec', 'csc',
    'lim', 'inf', 'sup', 'max', 'min', 'log', 'exp', 'det', 'gcd', 'deg', 'dim', 'ker', 'arg', 'ln',
];

// a function name standing alone: not part of a command (`\sin`, `\infty`) or a longer word
const BARE = new RegExp(`(?<![\\\\A-Za-z])(${FUNCTIONS.join('|')})(?![A-Za-z])`, 'g');

export function tidyLatex(latex: string): string {
    return latex
        .replace(BARE, '\\$1')
        // a limit's arrow reads better as \to
        // (a space only where a letter follows, so `\to x` doesn't become the unknown `\tox`)
        .replace(/(\\lim_\{[^{}]*?)\\rightarrow(?=([A-Za-z])?)/g, (_, pre: string, letter?: string) => `${pre}\\to${letter ? ' ' : ''}`)
        .trim();
}
