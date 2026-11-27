import { useRef, useState, type DragEvent, type PointerEvent, type RefObject } from 'react';
import { useResponsiveCanvas } from '../hooks/useResponsiveCanvas';

interface Props {
    canvasRef: RefObject<HTMLCanvasElement | null>;
    isEraser: boolean;
    strokeSize: number;
    // uploaded image shown instead of the drawing
    overlay: string | null;
    empty: boolean;
    onStrokeStart: () => void;
    onStrokeEnd: () => void;
    onDropFile: (file: File) => void;
}

// drawing surface; the eraser clears to transparent
export function Canvas({ canvasRef, isEraser, strokeSize, overlay, empty, onStrokeStart, onStrokeEnd, onDropFile }: Props) {
    const containerRef = useRef<HTMLDivElement>(null);
    const drawing = useRef(false);
    const [dragOver, setDragOver] = useState(false);
    useResponsiveCanvas(containerRef, canvasRef);

    const ctx = () => canvasRef.current?.getContext('2d', { willReadFrequently: true }) ?? null;
    const pos = (e: PointerEvent) => {
        const rect = canvasRef.current!.getBoundingClientRect();
        return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    function start(e: PointerEvent<HTMLCanvasElement>) {
        const c = ctx();
        if (!c || overlay) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drawing.current = true;
        onStrokeStart();
        const { x, y } = pos(e);
        c.globalCompositeOperation = isEraser ? 'destination-out' : 'source-over';
        c.strokeStyle = '#141413';
        c.lineWidth = isEraser ? strokeSize * 3 : strokeSize;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + 0.01, y);
        c.stroke();
    }

    function move(e: PointerEvent) {
        if (!drawing.current) return;
        const c = ctx();
        const { x, y } = pos(e);
        c?.lineTo(x, y);
        c?.stroke();
    }

    function end() {
        if (!drawing.current) return;
        drawing.current = false;
        const c = ctx();
        if (c) c.globalCompositeOperation = 'source-over';
        onStrokeEnd();
    }

    function drop(e: DragEvent) {
        e.preventDefault();
        setDragOver(false);
        const file = Array.from(e.dataTransfer.files).find((f) => f.type.startsWith('image/'));
        if (file) onDropFile(file);
    }

    return (
        <div
            ref={containerRef}
            className={`sheet relative w-full aspect-[4/3] sm:aspect-[16/9] outline-offset-[-1px] ${dragOver ? 'outline outline-1 outline-dashed outline-ink/40' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={drop}
        >
            <canvas
                ref={canvasRef}
                aria-label="Drawing canvas. Draw an equation with your mouse, pen or finger."
                className="absolute inset-0 w-full h-full touch-none"
                style={{ cursor: overlay ? 'default' : isEraser ? 'cell' : 'crosshair' }}
                onPointerDown={start}
                onPointerMove={move}
                onPointerUp={end}
                onPointerCancel={end}
            />

            {empty && !overlay && (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none select-none">
                    <span className="text-[15px] text-ink/70">{dragOver ? 'Drop to use this image' : 'Draw an equation here'}</span>
                    {!dragOver && <span className="mt-1 text-[13px] text-muted">Or drop an image, or paste one with <kbd>Ctrl V</kbd></span>}
                </div>
            )}

            {overlay && (
                <img src={overlay} alt="Your uploaded image" className="absolute inset-0 m-auto max-w-[86%] max-h-[86%] object-contain mix-blend-multiply pointer-events-none" />
            )}
        </div>
    );
}
