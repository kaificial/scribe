import { useEffect, useRef, useState, type DragEvent, type PointerEvent } from 'react';
import {
    drawStroke, drawStrokes, fitView, strokeBounds, toWorld, zoomAt,
    MAX_ZOOM, MIN_ZOOM, type Point, type Stroke, type View,
} from '../utils/sketch';

export type Tool = 'pen' | 'eraser' | 'pan';

interface Props {
    strokes: Stroke[];
    tool: Tool;
    strokeSize: number;
    // uploaded image shown instead of the drawing
    overlay: string | null;
    empty: boolean;
    onStroke: (stroke: Stroke) => void;
    onDropFile: (file: File) => void;
}

const HOME: View = { scale: 1, x: 0, y: 0 };
const GRID = 16; // graph-paper square in world units, matching the page background
const STEP = 1.25; // zoom button factor

const isTyping = (t: EventTarget | null) =>
    t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName));

// zoomable, pannable drawing surface. strokes live in world space, the view maps them to the board
// zoom: ctrl or cmd + scroll, pinch, or the buttons. pan: the pan tool, holding space, middle drag, two fingers
export function Canvas({ strokes, tool, strokeSize, overlay, empty, onStroke, onDropFile }: Props) {
    const boxRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [size, setSize] = useState({ w: 0, h: 0 });
    const [view, setView] = useState<View>(HOME);
    const [space, setSpace] = useState(false);
    const [panning, setPanning] = useState(false);
    const [dragOver, setDragOver] = useState(false);

    const live = useRef<Stroke | null>(null);
    const pan = useRef<{ from: Point; view: View } | null>(null);
    const touches = useRef(new Map<number, Point>());
    const pinch = useRef<{ dist: number; mid: Point; view: View } | null>(null);
    const hovering = useRef(false);

    const ctx = () => canvasRef.current?.getContext('2d') ?? null;
    const local = (e: { clientX: number; clientY: number }): Point => {
        const r = canvasRef.current!.getBoundingClientRect();
        return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const applyView = (c: CanvasRenderingContext2D, v: View) => {
        const k = (window.devicePixelRatio || 1) * v.scale;
        c.setTransform(k, 0, 0, k, -v.x * k, -v.y * k);
    };

    // track the board size
    useEffect(() => {
        const el = boxRef.current;
        if (!el) return;
        const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
        ro.observe(el);
        return () => ro.disconnect();
    }, []);

    // full redraw whenever the strokes, the view or the size change
    useEffect(() => {
        const canvas = canvasRef.current, c = ctx();
        if (!canvas || !c || !size.w) return;
        const dpr = window.devicePixelRatio || 1;
        const W = Math.round(size.w * dpr), H = Math.round(size.h * dpr);
        if (canvas.width !== W) canvas.width = W;
        if (canvas.height !== H) canvas.height = H;
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.clearRect(0, 0, W, H);
        applyView(c, view);
        drawStrokes(c, strokes);
        if (live.current) drawStroke(c, live.current);
    }, [strokes, view, size]);

    // ctrl/cmd + wheel (and trackpad pinch) zooms at the cursor; plain wheel keeps scrolling the page
    useEffect(() => {
        const el = boxRef.current;
        if (!el) return;
        const onWheel = (e: WheelEvent) => {
            if (!(e.ctrlKey || e.metaKey)) return;
            e.preventDefault();
            const p = local(e);
            const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
            setView((v) => zoomAt(v, p.x, p.y, Math.exp(-dy * 0.0025)));
        };
        el.addEventListener('wheel', onWheel, { passive: false });
        return () => el.removeEventListener('wheel', onWheel);
    }, []);

    // hold space over the board to pan
    useEffect(() => {
        const down = (e: KeyboardEvent) => {
            if (e.code !== 'Space' || !hovering.current || isTyping(e.target)) return;
            e.preventDefault();
            setSpace(true);
        };
        const up = (e: KeyboardEvent) => { if (e.code === 'Space') setSpace(false); };
        window.addEventListener('keydown', down);
        window.addEventListener('keyup', up);
        return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
    }, []);

    const startPinch = () => {
        const [a, b] = [...touches.current.values()];
        pinch.current = { dist: Math.hypot(b.x - a.x, b.y - a.y) || 1, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, view };
    };

    function down(e: PointerEvent<HTMLCanvasElement>) {
        const p = local(e);
        if (e.pointerType === 'touch') {
            touches.current.set(e.pointerId, p);
            if (touches.current.size === 2) {
                // a second finger turns the gesture into pan and zoom; drop the stroke it started
                live.current = null;
                setView((v) => ({ ...v }));
                startPinch();
                return;
            }
        }
        e.currentTarget.setPointerCapture(e.pointerId);

        if (tool === 'pan' || space || e.button === 1) {
            e.preventDefault();
            pan.current = { from: p, view };
            setPanning(true);
            return;
        }
        if (e.button !== 0 || overlay) return;
        live.current = { points: [toWorld(view, p.x, p.y)], size: strokeSize, erase: tool === 'eraser' };
        const c = ctx();
        if (c) { applyView(c, view); drawStroke(c, live.current); }
    }

    function move(e: PointerEvent<HTMLCanvasElement>) {
        const p = local(e);
        if (touches.current.has(e.pointerId)) touches.current.set(e.pointerId, p);

        if (pinch.current && touches.current.size === 2) {
            const [a, b] = [...touches.current.values()];
            const start = pinch.current;
            const scale = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, start.view.scale * (Math.hypot(b.x - a.x, b.y - a.y) / start.dist)));
            const anchor = toWorld(start.view, start.mid.x, start.mid.y);
            const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
            setView({ scale, x: anchor.x - mid.x / scale, y: anchor.y - mid.y / scale });
            return;
        }
        if (pan.current) {
            const { from, view: v } = pan.current;
            setView({ ...v, x: v.x - (p.x - from.x) / v.scale, y: v.y - (p.y - from.y) / v.scale });
            return;
        }
        if (live.current) {
            const s = live.current;
            s.points.push(toWorld(view, p.x, p.y));
            const c = ctx();
            if (c) { applyView(c, view); drawStroke(c, s, s.points.length - 2); }
        }
    }

    function up(e: PointerEvent<HTMLCanvasElement>) {
        touches.current.delete(e.pointerId);
        if (touches.current.size < 2) pinch.current = null;
        if (pan.current) { pan.current = null; setPanning(false); }
        if (live.current) {
            const s = live.current;
            live.current = null;
            onStroke(s);
        }
    }

    function drop(e: DragEvent) {
        e.preventDefault();
        setDragOver(false);
        const file = Array.from(e.dataTransfer.files).find((f) => f.type.startsWith('image/'));
        if (file) onDropFile(file);
    }

    const zoomBy = (f: number) => setView((v) => zoomAt(v, size.w / 2, size.h / 2, f));
    const fit = () => {
        const b = strokeBounds(strokes);
        setView(b && size.w ? fitView(b, size.w, size.h) : HOME);
    };

    // graph paper follows the view; squares double up when zoomed far out so lines never turn to noise
    let grid = GRID;
    while (grid * view.scale < 12) grid *= 2;
    const g = grid * view.scale;
    const ox = -view.x * view.scale, oy = -view.y * view.scale;

    const cursor = panning ? 'grabbing'
        : tool === 'pan' || space ? 'grab'
        : overlay ? 'default'
        : tool === 'eraser' ? 'cell' : 'crosshair';

    return (
        <div
            ref={boxRef}
            className={`board relative w-full overflow-hidden aspect-[4/3] sm:aspect-[16/9] outline-offset-[-1px] ${dragOver ? 'outline outline-2 outline-dashed outline-ink/50' : ''}`}
            style={{
                backgroundSize: `${g}px ${g}px`,
                backgroundPosition: `${ox}px ${oy}px`,
            }}
            onPointerEnter={() => { hovering.current = true; }}
            onPointerLeave={() => { hovering.current = false; }}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={drop}
        >
            <canvas
                ref={canvasRef}
                aria-label="Drawing canvas. Draw an equation with your mouse, pen or finger. Hold Ctrl and scroll to zoom, hold Space and drag to pan."
                className="absolute inset-0 w-full h-full touch-none"
                style={{ cursor }}
                onPointerDown={down}
                onPointerMove={move}
                onPointerUp={up}
                onPointerCancel={up}
                onAuxClick={(e) => e.preventDefault()}
            />

            {empty && !overlay && (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none select-none">
                    <span className="text-[15px] text-ink/70">{dragOver ? 'Drop to use this image' : 'Draw an equation here'}</span>
                    {!dragOver && (
                        <>
                            <span className="mt-1 text-[13px] text-muted">Or drop an image, or paste one with <kbd>Ctrl V</kbd></span>
                            <span className="mt-3 text-[12px] text-faint">Need more room? Zoom out with <kbd>Ctrl</kbd> + scroll, pan with <kbd>Space</kbd> + drag</span>
                        </>
                    )}
                </div>
            )}

            {overlay && (
                <img src={overlay} alt="Your uploaded image" className="absolute inset-0 m-auto max-w-[86%] max-h-[86%] object-contain mix-blend-multiply pointer-events-none" />
            )}

            {!overlay && (
                <div className="zoom-bar absolute right-2.5 bottom-2.5" role="group" aria-label="Zoom">
                    <button onClick={() => zoomBy(1 / STEP)} disabled={view.scale <= MIN_ZOOM} aria-label="Zoom out" title="Zoom out">−</button>
                    <button onClick={() => setView((v) => zoomAt(v, size.w / 2, size.h / 2, 1 / v.scale))} className="w-[46px] tabular-nums" title="Reset to 100%">
                        {Math.round(view.scale * 100)}%
                    </button>
                    <button onClick={() => zoomBy(STEP)} disabled={view.scale >= MAX_ZOOM} aria-label="Zoom in" title="Zoom in">+</button>
                    <span className="mx-0.5 h-4 w-px bg-edge" aria-hidden="true" />
                    <button onClick={fit} title="Fit the drawing to the board">Fit</button>
                </div>
            )}
        </div>
    );
}
