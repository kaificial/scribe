// the drawing as vector strokes in world space, plus the view that maps it onto the board
// strokes redraw sharp at any zoom, and undo is a replay instead of a stack of bitmaps

import type { BoundingBox } from './imageProcessing';

export interface Point { x: number; y: number }
export interface Stroke { points: Point[]; size: number; erase: boolean }
// history entries: a stroke, or a clear that hides everything before it (so clear can be undone)
export type Action = Stroke | 'clear';

// world point at the board's top-left corner, and screen px per world unit
export interface View { scale: number; x: number; y: number }

export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 4;
export const INK = '#141413';
// the eraser is wider than the pen at the same size setting
const ERASER_SCALE = 3;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function visibleStrokes(actions: Action[]): Stroke[] {
    return actions.slice(actions.lastIndexOf('clear') + 1) as Stroke[];
}

export const hasInk = (strokes: Stroke[]) => strokes.some((s) => !s.erase);

// bounds of the pen strokes, including their thickness
export function strokeBounds(strokes: Stroke[]): BoundingBox | null {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const s of strokes) {
        if (s.erase) continue;
        const r = s.size / 2;
        for (const p of s.points) {
            minX = Math.min(minX, p.x - r); minY = Math.min(minY, p.y - r);
            maxX = Math.max(maxX, p.x + r); maxY = Math.max(maxY, p.y + r);
        }
    }
    return minX === Infinity ? null : { minX, minY, maxX, maxY };
}

// draws a stroke, or only its tail from point `from` when extending a live stroke.
// `penWidth` overrides the pen's own size (erasers keep theirs, so what they rubbed out stays rubbed out)
export function drawStroke(ctx: CanvasRenderingContext2D, s: Stroke, from = 0, penWidth?: number) {
    const pts = s.points;
    if (!pts.length) return;
    ctx.globalCompositeOperation = s.erase ? 'destination-out' : 'source-over';
    ctx.strokeStyle = INK;
    ctx.lineWidth = s.erase ? s.size * ERASER_SCALE : penWidth ?? s.size;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const start = Math.max(0, Math.min(from, pts.length - 1));
    ctx.moveTo(pts[start].x, pts[start].y);
    // a single tap still leaves a dot
    if (pts.length === 1) ctx.lineTo(pts[0].x + 0.01, pts[0].y);
    for (let i = start + 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
}

export function drawStrokes(ctx: CanvasRenderingContext2D, strokes: Stroke[], penWidth?: number) {
    for (const s of strokes) drawStroke(ctx, s, 0, penWidth);
}

export const toWorld = (v: View, px: number, py: number): Point => ({ x: v.x + px / v.scale, y: v.y + py / v.scale });

// zoom by `factor` keeping the world point under (px, py) fixed on screen
export function zoomAt(v: View, px: number, py: number, factor: number): View {
    const scale = clamp(v.scale * factor, MIN_ZOOM, MAX_ZOOM);
    const w = toWorld(v, px, py);
    return { scale, x: w.x - px / scale, y: w.y - py / scale };
}

// frame the drawing in a w x h board, never zooming in past 2x
export function fitView(b: BoundingBox, w: number, h: number, pad = 40): View {
    const bw = Math.max(1, b.maxX - b.minX), bh = Math.max(1, b.maxY - b.minY);
    const scale = clamp(Math.min((w - pad * 2) / bw, (h - pad * 2) / bh), MIN_ZOOM, 2);
    return { scale, x: b.minX + bw / 2 - w / (2 * scale), y: b.minY + bh / 2 - h / (2 * scale) };
}
