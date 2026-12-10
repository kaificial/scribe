import { describe, expect, it } from 'vitest';
import { buildFlower, COLS, ROWS, GROWN } from './field';

describe('buildFlower', () => {
    const { cells, decor } = buildFlower();

    it('is deterministic', () => {
        expect(buildFlower().cells).toEqual(cells);
    });

    it('keeps every cell and decoration on the grid', () => {
        for (const c of cells) {
            expect(c.x).toBeGreaterThanOrEqual(0);
            expect(c.x).toBeLessThan(COLS);
            expect(c.y).toBeGreaterThanOrEqual(0);
            expect(c.y).toBeLessThan(ROWS);
            expect(c.tone).toBeGreaterThanOrEqual(0);
            expect(c.tone).toBeLessThanOrEqual(1);
        }
        for (const d of decor) expect(d.x < COLS && d.y < ROWS).toBe(true);
    });

    it('grows stem, then leaves, then the bloom, all within the grow time', () => {
        const mean = (k: string) => {
            const r = cells.filter((c) => c.kind === k).map((c) => c.reveal);
            expect(r.length).toBeGreaterThan(0);
            return r.reduce((a, b) => a + b, 0) / r.length;
        };
        expect(mean('stem')).toBeLessThan(mean('leaf'));
        expect(mean('leaf')).toBeLessThan(mean('petal'));
        expect(Math.max(...cells.filter((c) => c.kind !== 'stray').map((c) => c.reveal))).toBeLessThanOrEqual(GROWN);
    });
});
