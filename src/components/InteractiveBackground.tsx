import { useEffect, useRef } from 'react';

const GRID = 16; // graph-paper square, shared with the drawing board
const REACH = 500; // how far from the cursor a box still reacts, in px

interface Box { x: number; y: number; w: number; h: number; opacity: number }

// dashed boxes scattered over a region given as fractions of the viewport
function scatter(count: number, area: { x: number; y: number; w: number; h: number }, size: [number, number], opacity: [number, number]): Box[] {
    const between = ([lo, hi]: [number, number]) => lo + Math.random() * (hi - lo);
    return Array.from({ length: count }, () => ({
        x: (area.x + Math.random() * area.w) * window.innerWidth,
        y: (area.y + Math.random() * area.h) * window.innerHeight,
        w: between(size),
        h: between(size),
        opacity: between(opacity),
    }));
}

// fixed page backdrop: paper grain, graph paper, a few drafting boxes that lean toward the cursor,
// and a faint crosshair
export function InteractiveBackground() {
    const canvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (!canvas || !ctx) return;

        let frame = 0;
        let width = 0, height = 0;
        const mouse = { x: -1000, y: -1000 };

        const resize = () => {
            width = canvas.width = window.innerWidth;
            height = canvas.height = window.innerHeight;
        };
        const onMouseMove = (e: MouseEvent) => {
            mouse.x = e.clientX;
            mouse.y = e.clientY;
        };
        window.addEventListener('resize', resize);
        window.addEventListener('mousemove', onMouseMove);
        resize();

        const boxes = [
            ...scatter(15, { x: 0, y: 0, w: 1, h: 1 }, [50, 200], [0.05, 0.15]),
            ...scatter(2, { x: 0, y: 0, w: 0.3, h: 0.3 }, [40, 120], [0.03, 0.09]),
            ...scatter(4, { x: 0.65, y: 0, w: 0.3, h: 0.3 }, [40, 120], [0.03, 0.09]),
        ];

        const drawGrid = () => {
            ctx.lineWidth = 1;
            ctx.strokeStyle = 'rgba(40, 60, 80, 0.05)';
            ctx.beginPath();
            for (let x = 0; x < width; x += GRID) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, height); }
            for (let y = 0; y < height; y += GRID) { ctx.moveTo(0, y + 0.5); ctx.lineTo(width, y + 0.5); }
            ctx.stroke();
        };

        const drawBox = (box: Box) => {
            const pull = Math.max(0, 1 - Math.hypot(mouse.x - (box.x + box.w / 2), mouse.y - (box.y + box.h / 2)) / REACH);
            ctx.strokeStyle = `rgba(0, 0, 0, ${box.opacity + pull * 0.1})`;
            ctx.setLineDash([5, 5]);
            ctx.strokeRect(box.x - pull * 10, box.y - pull * 10, box.w + pull * 20, box.h + pull * 20);
            ctx.setLineDash([]);

            ctx.fillStyle = `rgba(0, 0, 0, ${0.1 + pull * 0.2})`;
            for (const [cx, cy] of [[box.x, box.y], [box.x + box.w, box.y], [box.x, box.y + box.h], [box.x + box.w, box.y + box.h]]) {
                ctx.fillRect(cx - 2, cy - 2, 4, 4);
            }
        };

        const drawCrosshair = () => {
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.05)';
            ctx.beginPath();
            ctx.moveTo(mouse.x, 0); ctx.lineTo(mouse.x, height);
            ctx.moveTo(0, mouse.y); ctx.lineTo(width, mouse.y);
            ctx.stroke();
        };

        const draw = () => {
            ctx.clearRect(0, 0, width, height);
            drawGrid();
            boxes.forEach(drawBox);
            drawCrosshair();
            frame = requestAnimationFrame(draw);
        };
        draw();

        return () => {
            window.removeEventListener('resize', resize);
            window.removeEventListener('mousemove', onMouseMove);
            cancelAnimationFrame(frame);
        };
    }, []);

    return (
        <>
            <div className="paper-texture fixed inset-0 pointer-events-none z-0" aria-hidden="true" />
            <canvas ref={canvasRef} className="fixed inset-0 pointer-events-none z-0" aria-hidden="true" />
        </>
    );
}
