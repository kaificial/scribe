import { describe, expect, it } from 'vitest';
import { fitView, hasInk, strokeBounds, toWorld, visibleStrokes, zoomAt, MAX_ZOOM, MIN_ZOOM, type Action, type Stroke } from './sketch';

const pen = (points: [number, number][], size = 4): Stroke => ({ points: points.map(([x, y]) => ({ x, y })), size, erase: false });
const eraser = (points: [number, number][]): Stroke => ({ ...pen(points), erase: true });

describe('visibleStrokes', () => {
    it('shows only what comes after the last clear', () => {
        const a = pen([[0, 0]]), b = pen([[1, 1]]), c = pen([[2, 2]]);
        const actions: Action[] = [a, 'clear', b, c];
        expect(visibleStrokes(actions)).toEqual([b, c]);
        expect(visibleStrokes([a, b])).toEqual([a, b]);
        expect(visibleStrokes([a, 'clear'])).toEqual([]);
    });
});

describe('hasInk', () => {
    it('needs at least one pen stroke', () => {
        expect(hasInk([])).toBe(false);
        expect(hasInk([eraser([[0, 0]])])).toBe(false);
        expect(hasInk([eraser([[0, 0]]), pen([[0, 0]])])).toBe(true);
    });
});

describe('strokeBounds', () => {
    it('covers pen strokes including their thickness, ignoring the eraser', () => {
        expect(strokeBounds([pen([[10, 20], [30, 5]], 4), eraser([[-500, -500]])])).toEqual({ minX: 8, minY: 3, maxX: 32, maxY: 22 });
        expect(strokeBounds([eraser([[0, 0]])])).toBeNull();
    });
});

describe('zoomAt', () => {
    it('keeps the world point under the cursor fixed', () => {
        const v = { scale: 1, x: 100, y: 50 };
        const before = toWorld(v, 200, 120);
        const after = zoomAt(v, 200, 120, 2);
        expect(after.scale).toBe(2);
        const p = toWorld(after, 200, 120);
        expect(p.x).toBeCloseTo(before.x);
        expect(p.y).toBeCloseTo(before.y);
    });

    it('clamps to the zoom range', () => {
        expect(zoomAt({ scale: 1, x: 0, y: 0 }, 0, 0, 100).scale).toBe(MAX_ZOOM);
        expect(zoomAt({ scale: 1, x: 0, y: 0 }, 0, 0, 0.001).scale).toBe(MIN_ZOOM);
    });
});

describe('fitView', () => {
    it('centres the drawing and zooms out to fit a wide one', () => {
        const v = fitView({ minX: 0, minY: 0, maxX: 2000, maxY: 400 }, 800, 450, 40);
        expect(v.scale).toBeCloseTo(720 / 2000);
        const centre = toWorld(v, 400, 225);
        expect(centre.x).toBeCloseTo(1000);
        expect(centre.y).toBeCloseTo(200);
    });

    it('never zooms in past 2x on a tiny drawing', () => {
        expect(fitView({ minX: 0, minY: 0, maxX: 10, maxY: 10 }, 800, 450).scale).toBe(2);
    });
});
