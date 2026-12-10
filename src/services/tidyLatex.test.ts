import { describe, expect, it } from 'vitest';
import { tidyLatex } from './tidyLatex';

describe('tidyLatex', () => {
    it('restores the backslash on function names', () => {
        expect(tidyLatex('lim_{x\\rightarrow0}sin(\\frac{1}{x})')).toBe('\\lim_{x\\to0}\\sin(\\frac{1}{x})');
        expect(tidyLatex('inf_{x:g(x)\\le y}f(x)')).toBe('\\inf_{x:g(x)\\le y}f(x)');
        expect(tidyLatex('y=log(x)+ln x')).toBe('y=\\log(x)+\\ln x');
    });

    it('takes the longest name', () => {
        expect(tidyLatex('sinh(x)+arctan(y)')).toBe('\\sinh(x)+\\arctan(y)');
    });

    it('leaves commands and longer words alone', () => {
        expect(tidyLatex('\\sin x+\\infty')).toBe('\\sin x+\\infty');
        expect(tidyLatex('Spec(A/p)')).toBe('Spec(A/p)');
        expect(tidyLatex('\\sinh x')).toBe('\\sinh x');
        expect(tidyLatex('\\mathrm{since}')).toBe('\\mathrm{since}');
    });

    it('only turns the arrow inside a limit into \\to', () => {
        expect(tidyLatex('f\\rightarrow g')).toBe('f\\rightarrow g');
        expect(tidyLatex('lim_{n\\rightarrow\\infty}a_{n}')).toBe('\\lim_{n\\to\\infty}a_{n}');
        expect(tidyLatex('lim_{h\\rightarrow x}f')).toBe('\\lim_{h\\to x}f');
    });
});
