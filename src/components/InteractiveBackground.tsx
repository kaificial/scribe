import { useEffect, useRef } from 'react';

const GRID = 16; // graph-paper square, shared with the drawing board

// fixed page backdrop: paper grain, graph paper and a faint crosshair that follows the cursor
export function InteractiveBackground() {
    const canvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (!canvas || !ctx) return;

        let frame = 0;
        let width = 0, height = 0;
        const mouse = { x: -1000, y: -1000 };

        const draw = () => {
            frame = 0;
            ctx.clearRect(0, 0, width, height);
            ctx.lineWidth = 1;
            ctx.strokeStyle = 'rgba(40, 60, 80, 0.05)';
            ctx.beginPath();
            for (let x = 0; x < width; x += GRID) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, height); }
            for (let y = 0; y < height; y += GRID) { ctx.moveTo(0, y + 0.5); ctx.lineTo(width, y + 0.5); }
            ctx.stroke();

            ctx.strokeStyle = 'rgba(0, 0, 0, 0.05)';
            ctx.beginPath();
            ctx.moveTo(mouse.x, 0); ctx.lineTo(mouse.x, height);
            ctx.moveTo(0, mouse.y); ctx.lineTo(width, mouse.y);
            ctx.stroke();
        };

        // nothing moves on its own, so only redraw when the window or cursor does
        const schedule = () => { if (!frame) frame = requestAnimationFrame(draw); };
        const resize = () => {
            width = canvas.width = window.innerWidth;
            height = canvas.height = window.innerHeight;
            schedule();
        };
        const onMouseMove = (e: MouseEvent) => {
            mouse.x = e.clientX;
            mouse.y = e.clientY;
            schedule();
        };
        window.addEventListener('resize', resize);
        window.addEventListener('mousemove', onMouseMove);
        resize();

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
