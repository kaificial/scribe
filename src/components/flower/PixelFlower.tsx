import { useEffect, useRef } from 'react';
import { buildFlower, COLS, ROWS, GROWN, hash, type Cell, type Decor } from './field';

// light to dark, one row per family in field.ts
const FAMILIES = [
    ['#FBF1C7', '#F6DE79', '#F0C531', '#D9A406', '#8A6503', '#7A6A45'], // petal gold, a faded umber at the darkest for the seams
    ['#FDF8DC', '#FBEFA8', '#F7E070', '#E8C53A', '#A3820F', '#857652'], // petal lemon
    ['#EEEDE9', '#CFCCC4', '#A19D93', '#6E6A61', '#3B3934', '#161513'], // stem and leaves, neutral
    ['#C9C6BF', '#8D8A83', '#56534D', '#33312D', '#1C1B19', '#0E0E0D'], // ink core
];
const SPARK = '#F5C518';
const INK = '#1C1B19';
const LEVELS = 6;
// extra atlas row after the families
const X_SPARK = 0, X_CROSS = 1, X_PLUS = 2, X_DOT = 3;

// seconds a cell takes to fade in
const FADE = 0.45;

type Glyph = 'dot' | 'x' | 'o' | 'c' | 'plus' | null;

// glyph marks on a 5x5 grid
const MARKS: Record<Exclude<Glyph, null>, number[][]> = {
    dot: [[2, 2]],
    x: [[0, 0], [1, 1], [2, 2], [3, 3], [4, 4], [4, 0], [3, 1], [1, 3], [0, 4]],
    o: [[1, 1], [2, 1], [3, 1], [1, 2], [3, 2], [1, 3], [2, 3], [3, 3]],
    c: [[1, 1], [2, 1], [3, 1], [1, 2], [1, 3], [2, 3], [3, 3]],
    plus: [[2, 0], [2, 1], [2, 2], [2, 3], [2, 4], [0, 2], [1, 2], [3, 2], [4, 2]],
};

// one sprite: an optional block of colour with a small mark inside, like type set in a grid
function sprite(ctx: CanvasRenderingContext2D, ox: number, oy: number, c: number, bg: string | null, glyph: Glyph, fg: string) {
    const gap = Math.max(1, Math.round(c / 7));
    const body = c - gap;
    if (bg) { ctx.fillStyle = bg; ctx.fillRect(ox, oy, body, body); }
    if (!glyph) return;
    ctx.fillStyle = fg;
    // too small for a 5x5 mark: fall back to a dot
    const marks = body < 7 ? MARKS.dot : MARKS[glyph];
    const u = body / 5;
    for (const [mx, my] of marks) {
        const x0 = Math.round(ox + mx * u), y0 = Math.round(oy + my * u);
        ctx.fillRect(x0, y0, Math.max(1, Math.round(ox + (mx + 1) * u) - x0), Math.max(1, Math.round(oy + (my + 1) * u) - y0));
    }
}

function buildAtlas(c: number): HTMLCanvasElement {
    const atlas = document.createElement('canvas');
    atlas.width = c * LEVELS;
    atlas.height = c * (FAMILIES.length + 1);
    const ctx = atlas.getContext('2d')!;
    FAMILIES.forEach((p, f) => {
        const y = f * c;
        sprite(ctx, 0 * c, y, c, null, 'dot', p[2]);
        sprite(ctx, 1 * c, y, c, null, 'x', p[2]);
        sprite(ctx, 2 * c, y, c, p[0], 'o', p[3]);
        sprite(ctx, 3 * c, y, c, p[1], 'c', p[4]);
        sprite(ctx, 4 * c, y, c, p[3], 'x', p[0]);
        sprite(ctx, 5 * c, y, c, p[5], 'dot', p[3]);
    });
    const y = FAMILIES.length * c;
    sprite(ctx, X_SPARK * c, y, c, SPARK, 'dot', '#4A3602');
    sprite(ctx, X_CROSS * c, y, c, null, 'x', INK);
    sprite(ctx, X_PLUS * c, y, c, null, 'plus', INK);
    sprite(ctx, X_DOT * c, y, c, null, 'dot', INK);
    return atlas;
}

// smoothstep on a clamped 0..1 input
const smooth = (v: number) => {
    const x = Math.max(0, Math.min(1, v));
    return x * x * (3 - 2 * x);
};

let cached: { cells: Cell[]; decor: Decor[] } | null = null;
const flower = () => (cached ??= buildFlower());

interface Props {
    className?: string;
}

// a pixel-mosaic flower: the stem climbs, the leaves unfurl, the bloom fades open outward,
// then it keeps living: a tonal wave, a breathing rim and drifting pollen
export function PixelFlower({ className = '' }: Props) {
    const boxRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const box = boxRef.current, canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (!box || !canvas || !ctx) return;

        const { cells, decor } = flower();
        const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        let c = 0;
        let atlas: HTMLCanvasElement | null = null;
        let start = performance.now();
        let raf = 0, visible = true;

        const extra = (i: number) => [i * c, FAMILIES.length * c] as const;
        // x and y may be fractional, so drifting things glide instead of hopping cell to cell
        const put = (sx: number, sy: number, x: number, y: number, alpha = 1) => {
            if (alpha <= 0.01 || x < 0 || y < 0 || x > COLS - 1 || y > ROWS - 1) return;
            ctx.globalAlpha = Math.min(1, alpha);
            ctx.drawImage(atlas!, sx, sy, c, c, Math.round(x * c), Math.round(y * c), c, c);
        };
        // a tone between two levels crossfades their sprites, so shading never snaps
        const shade = (cell: Cell, tone: number, alpha: number) => {
            const v = Math.max(0, Math.min(1, tone)) * (LEVELS - 1);
            const lo = Math.floor(v), f = v - lo;
            const sy = cell.family * c;
            // levels 0 and 1 have no backing block, so they have to fade out as the next fades in
            put(lo * c, sy, cell.x, cell.y, alpha * (lo < 2 ? 1 - f : 1));
            if (f > 0) put((lo + 1) * c, sy, cell.x, cell.y, alpha * f);
        };

        const draw = (t: number) => {
            if (!atlas) return;
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            // how far an element has eased from "just landed" into the idle animation, 0..1.
            // every effect is scaled by this, so growth hands over to the idle motion
            // cell by cell instead of everything switching on in one frame
            const life = (since: number, over = 1.4) => (still ? 0 : smooth((t - since) / over));
            // a slow 0..1 swell, offset per element
            const swell = (rate: number, phase: number) => 0.5 + 0.5 * Math.sin(t * rate + phase * Math.PI * 2);

            for (const cell of cells) {
                let alpha = smooth((t - cell.reveal + FADE / 2) / FADE);
                if (alpha <= 0) continue;
                const l = life(cell.reveal + 0.25);
                let tone = cell.tone;
                // seams hold steady so the petals stay separated
                if (l > 0 && !cell.seam) tone += l * 0.11 * Math.sin(t * 1.5 - cell.dist * 0.28);
                if (l > 0 && cell.kind === 'stray') alpha *= 1 - l * 0.6 * swell(1.3, cell.seed * 7);
                if (cell.kind === 'accent') put(...extra(X_SPARK), cell.x, cell.y, alpha);
                else shade(cell, tone, alpha);
            }

            for (const d of decor) {
                const appear = GROWN - 0.6 + d.seed * 0.8;
                const alpha = smooth((t - appear) / FADE);
                if (alpha <= 0) continue;
                // each mark holds still for a moment after it appears, then starts to twinkle
                const l = life(appear + 0.8 + d.seed * 1.2, 1.2);
                if (d.kind === 'cross') {
                    const turn = l * smooth(swell(1.6, d.seed * 5) * 2 - 0.5);
                    put(...extra(X_CROSS), d.x, d.y, alpha * (1 - turn));
                    put(...extra(X_PLUS), d.x, d.y, alpha * turn);
                } else if (d.kind === 'spark') {
                    put(...extra(X_SPARK), d.x, d.y, alpha * (1 - l * 0.7 * swell(1.4, d.seed * 5)));
                } else {
                    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
                        put(...extra(X_DOT), d.x + i * 2, d.y + j * 2, alpha * (1 - l * 0.8 * swell(1.2, hash(d.x + i, d.y + j))));
                    }
                }
            }

            // pollen: drifts up off the bloom, sideways a little, and fades in and out.
            // each grain waits its turn, so they launch one by one rather than all at once mid-flight
            if (!still && t > GROWN) {
                for (let p = 0; p < 16; p++) {
                    const period = 3 + hash(p, 0, 31) * 2;
                    const k = (t - GROWN) / period - hash(p, 1, 31) * 1.6;
                    if (k < 0) continue;
                    const n = Math.floor(k), phase = k - n;
                    const a = hash(p, n, 32) * Math.PI * 2;
                    const rad = 12 + hash(p, n, 33) * 12;
                    const x = 32 + Math.cos(a) * rad + Math.sin(phase * 3 + p) * 1.5;
                    const y = 24 + Math.sin(a) * rad * 0.8 - phase * 9;
                    const alpha = Math.sin(Math.PI * phase);
                    if (hash(p, n, 34) < 0.35) put(...extra(X_SPARK), x, y, alpha);
                    else put(1 * c, (p % 2) * c, x, y, alpha);
                }
            }
            ctx.globalAlpha = 1;
        };

        const frame = (now: number) => {
            raf = requestAnimationFrame(frame);
            if (visible) draw((now - start) / 1000);
        };

        const resize = () => {
            const dpr = window.devicePixelRatio || 1;
            const { width, height } = box.getBoundingClientRect();
            const next = Math.max(2, Math.floor(Math.min((width * dpr) / COLS, (height * dpr) / ROWS)));
            if (next === c) return;
            c = next;
            canvas.width = COLS * c;
            canvas.height = ROWS * c;
            canvas.style.width = `${canvas.width / dpr}px`;
            canvas.style.height = `${canvas.height / dpr}px`;
            // each sprite leaves a gap below it; pull the canvas down by that much so the
            // stem's last row lands exactly on the bottom edge of the box
            canvas.style.marginBottom = `${-Math.max(1, Math.round(c / 7)) / dpr}px`;
            atlas = buildAtlas(c);
            if (still) draw(Infinity);
        };

        const ro = new ResizeObserver(resize);
        ro.observe(box);
        resize();

        // stop drawing while scrolled out of view
        const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
        io.observe(box);

        if (!still) { start = performance.now(); raf = requestAnimationFrame(frame); }

        return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); };
    }, []);

    return (
        <div ref={boxRef} className={`flex items-end justify-center select-none pointer-events-none ${className}`} aria-hidden="true">
            <canvas ref={canvasRef} className="block" style={{ imageRendering: 'pixelated' }} />
        </div>
    );
}
