// the flower as a grid of cells: shape, tone, family and the moment each cell appears
// pure and deterministic, so the same flower draws on every load and can be tested

export const COLS = 64;
export const ROWS = 68;
// seconds until the flower is fully grown
export const GROWN = 2.8;

// 0 petal gold, 1 petal lemon, 2 stem and leaves, 3 ink core
export type Family = 0 | 1 | 2 | 3;
export type Kind = 'petal' | 'core' | 'stem' | 'leaf' | 'stray' | 'accent';

export interface Cell {
    x: number;
    y: number;
    kind: Kind;
    family: Family;
    tone: number;   // 0 light to 1 dark
    reveal: number; // seconds after start
    dist: number;   // distance from the bloom centre, drives the shimmer wave
    seed: number;   // 0..1, per-cell randomness
    seam?: boolean; // dark point where one petal meets another
}

export type DecorKind = 'cross' | 'spark' | 'dots';
export interface Decor { x: number; y: number; kind: DecorKind; seed: number }

// integer hash to 0..1
export function hash(x: number, y: number, z = 0): number {
    let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 1442695041)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
}

// smooth value noise, 0..1
function noise(x: number, y: number, z = 0): number {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy, z), b = hash(ix + 1, iy, z);
    const c = hash(ix, iy + 1, z), d = hash(ix + 1, iy + 1, z);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const CX = 32, CY = 24;

interface Petal { a: number; len: number; wid: number; fam: Family; z: number }
// angles in degrees, screen space, -90 is up; the gap at 90 leaves room for the stem
const PETALS: Petal[] = [
    { a: -90, len: 19, wid: 5.4, fam: 1, z: 0 },
    { a: -145, len: 22, wid: 6.3, fam: 0, z: 1 },
    { a: -35, len: 23, wid: 6.3, fam: 0, z: 1 },
    { a: 168, len: 20, wid: 5.4, fam: 1, z: 2 },
    { a: 12, len: 21, wid: 5.4, fam: 1, z: 2 },
    { a: 128, len: 16, wid: 5, fam: 0, z: 3 },
    { a: 52, len: 16, wid: 5, fam: 0, z: 3 },
];

const stemX = (y: number) => CX - 0.5 + 2 * Math.sin(((y - 29) / 39) * Math.PI * 1.1);

interface Leaf { b: [number, number]; q: [number, number]; t: [number, number]; w: number }
const LEAVES: Leaf[] = [
    { b: [stemX(55), 55], q: [17, 46], t: [3, 59], w: 6 },
    { b: [stemX(48), 48], q: [47, 39], t: [61, 45], w: 5.5 },
];

const quad = (l: Leaf, s: number): [number, number] => {
    const u = 1 - s;
    return [u * u * l.b[0] + 2 * u * s * l.q[0] + s * s * l.t[0], u * u * l.b[1] + 2 * u * s * l.q[1] + s * s * l.t[1]];
};

export function buildFlower(): { cells: Cell[]; decor: Decor[] } {
    const grid: (Cell | null)[] = new Array(COLS * ROWS).fill(null);
    const at = (x: number, y: number) => grid[y * COLS + x];
    const petalOf: (number | undefined)[] = new Array(COLS * ROWS);

    for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
            const px = x + 0.5, py = y + 0.5;
            const dx = px - CX, dy = py - CY;
            const r = Math.hypot(dx, dy);
            const seed = hash(x, y, 1);
            let cell: Cell | null = null;

            // petals: the highest one containing the cell wins
            let best: { p: Petal; k: number; tone: number } | null = null;
            PETALS.forEach((p, k) => {
                const a = (p.a * Math.PI) / 180;
                const u = dx * Math.cos(a) + dy * Math.sin(a);
                const v = -dx * Math.sin(a) + dy * Math.cos(a);
                const s = u / p.len;
                if (s < 0.02 || s > 1.08) return;
                const w = p.wid * Math.pow(Math.sin(Math.PI * Math.min(s, 1) * 0.94 + 0.06), 0.6);
                const edge = w + (noise(px * 0.35, py * 0.35, k + 10) - 0.5) * 1.2;
                if (Math.abs(v) > edge || edge <= 0) return;
                if (best && best.p.z >= p.z) return;
                let tone = 0.48 + 0.42 * Math.pow(1 - Math.min(s, 1), 1.4);  // dark at the base
                if (Math.abs(v) < 0.9 && s > 0.12 && s < 0.85) tone += 0.22;  // midrib
                if (Math.abs(v) / edge > 0.8 || s > 0.94) tone += 0.2;        // inked outline
                else if (Math.abs(v) / edge > 0.55) tone -= 0.12;             // light just inside it
                tone += (seed - 0.5) * 0.1 + (noise(px * 0.18, py * 0.18, 3) - 0.5) * 0.2;
                best = { p, k, tone: Math.min(tone, 0.82) }; // the darkest level is kept for the seams
            });
            if (best) {
                const b = best as { p: Petal; k: number; tone: number };
                petalOf[y * COLS + x] = b.k;
                cell = { x, y, kind: 'petal', family: b.p.fam, tone: clamp01(b.tone), reveal: 0, dist: r, seed };
            }

            // core and a broken ring of stamens on top of the petals
            if (r < 3.2) cell = { x, y, kind: 'core', family: 3, tone: clamp01(0.9 + (seed - 0.5) * 0.2), reveal: 0, dist: r, seed };
            else if (r < 5 && seed < 0.5) {
                const lit = seed < 0.14;
                cell = { x, y, kind: lit ? 'accent' : 'core', family: 3, tone: 0.55 + seed * 0.6, reveal: 0, dist: r, seed };
            }

            // stem, behind the petals
            if (!cell && py > 28) {
                const off = px - stemX(py);
                if (Math.abs(off) < 1.6) {
                    const lit = off > 0.55 && seed < 0.6;
                    cell = { x, y, kind: lit ? 'accent' : 'stem', family: 2, tone: lit ? 0.5 : 0.85, reveal: 0, dist: r, seed };
                }
            }

            // leaves: distance to a curved midrib, fattest in the middle
            if (!cell) {
                for (const l of LEAVES) {
                    let bd = Infinity, bs = 0;
                    for (let i = 0; i <= 60; i++) {
                        const [qx, qy] = quad(l, i / 60);
                        const d = Math.hypot(px - qx, py - qy);
                        if (d < bd) { bd = d; bs = i / 60; }
                    }
                    const w = l.w * Math.pow(Math.sin(Math.PI * bs), 0.75) + (noise(px * 0.4, py * 0.4, 20) - 0.5) * 2.2;
                    if (bd < w) {
                        let tone = 0.32 + 0.4 * (1 - bs);
                        if (bd < 0.8 && bs > 0.08 && bs < 0.9) tone += 0.3;          // midrib
                        if ((bs * 34 + bd * 1.6) % 3.2 < 0.9) tone += 0.14;          // side veins
                        tone += (seed - 0.5) * 0.24;
                        const lit = bd < 0.8 && seed < 0.18;
                        cell = { x, y, kind: lit ? 'accent' : 'leaf', family: 2, tone: clamp01(tone), reveal: 0, dist: r, seed };
                        break;
                    }
                }
            }

            grid[y * COLS + x] = cell;
        }
    }

    // seams: where two petals touch, ink the edge of the one on top
    const rank = (k: number) => PETALS[k].z * PETALS.length - k;
    grid.forEach((c, i) => {
        const k = petalOf[i];
        if (!c || c.kind !== 'petal' || k === undefined || c.dist < 5) return;
        const x = i % COLS;
        const touching = [x > 0 ? i - 1 : -1, x < COLS - 1 ? i + 1 : -1, i - COLS, i + COLS];
        if (touching.some((j) => { const o = petalOf[j]; return o !== undefined && rank(o) < rank(k); })) {
            c.tone = 1;
            c.seam = true;
        }
    });

    // reveal times: stem climbs, leaves unfurl, the bloom opens outward
    for (const c of grid) {
        if (!c) continue;
        if (c.kind === 'core' || (c.kind === 'accent' && c.dist < 5)) {
            c.reveal = 0.95 + c.seed * 0.2;
        } else if (c.kind === 'stem' || (c.kind === 'accent' && c.y > 28 && Math.abs(c.x + 0.5 - stemX(c.y + 0.5)) < 2)) {
            c.reveal = 0.05 + ((ROWS - c.y) / (ROWS - 28)) * 0.85;
        } else if (c.kind === 'leaf' || c.kind === 'accent') {
            c.reveal = 0.55 + (Math.abs(c.x + 0.5 - CX) / 30) * 0.75 + c.seed * 0.15;
        } else {
            c.reveal = 1.1 + (c.dist / 24) * 1.25 + c.seed * 0.3;
        }
    }

    // edges dissolve: break up the rim and scatter strays just outside it
    const owner: (Cell | null)[] = grid.slice();
    const depth = new Array(COLS * ROWS).fill(Infinity);
    let frontier: number[] = [];
    grid.forEach((c, i) => { if (c) { depth[i] = 0; frontier.push(i); } });
    for (let d = 1; d <= 4; d++) {
        const next: number[] = [];
        for (const i of frontier) {
            const x = i % COLS, y = (i / COLS) | 0;
            for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
                const nx = x + ox, ny = y + oy;
                if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
                const j = ny * COLS + nx;
                if (depth[j] !== Infinity) continue;
                depth[j] = d;
                owner[j] = owner[i];
                next.push(j);
            }
        }
        frontier = next;
    }
    const cells: Cell[] = [];
    for (let i = 0; i < grid.length; i++) {
        const x = i % COLS, y = (i / COLS) | 0;
        const c = grid[i];
        if (c) {
            const rim = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([ox, oy]) => !at(Math.min(COLS - 1, Math.max(0, x + ox)), Math.min(ROWS - 1, Math.max(0, y + oy))));
            if (rim && c.kind !== 'core' && hash(x, y, 5) < 0.2) c.tone = clamp01(c.tone * 0.35);
            cells.push(c);
            continue;
        }
        const d = depth[i], o = owner[i];
        if (!o || d === Infinity || o.kind === 'core') continue;
        const seed = hash(x, y, 2);
        if (seed < 0.42 * (1 - (d - 1) / 4)) {
            cells.push({
                x, y, kind: 'stray', family: o.family, tone: 0.08 + hash(x, y, 3) * 0.3,
                reveal: o.reveal + 0.15 + seed * 0.4, dist: Math.hypot(x + 0.5 - CX, y + 0.5 - CY), seed,
            });
        }
    }

    const decor: Decor[] = [
        ...[[4, 6], [58, 4], [61, 30], [2, 38], [55, 61], [9, 27], [47, 9], [24, 64]].map(([x, y]) => ({ x, y, kind: 'cross' as const })),
        ...[[56, 15], [5, 49], [61, 53], [19, 3], [40, 66]].map(([x, y]) => ({ x, y, kind: 'spark' as const })),
        ...[[0, 11], [57, 21], [1, 61], [44, 1]].map(([x, y]) => ({ x, y, kind: 'dots' as const })),
    ].map((d, i) => ({ ...d, seed: hash(d.x, d.y, i + 9) }));

    return { cells, decor };
}
