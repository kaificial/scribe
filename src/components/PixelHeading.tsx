import { useEffect, useRef, type ElementType } from 'react';

const FACE = 'Gloock';

interface Props {
    text: string;
    // rendered size in px
    size: number;
    // block size in px, snapped to whole device pixels
    pixel: number;
    // ink colour as #rrggbb
    color?: string;
    as?: ElementType;
    className?: string;
}

// serif drawn small on a canvas, thresholded and scaled up with nearest-neighbour
// the text stays in the dom for screen readers, search and copy
export function PixelHeading({ text, size, pixel, color = '#1C1B19', as: Tag = 'h1', className = '' }: Props) {
    const ref = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        let cancelled = false;
        const dpr = window.devicePixelRatio || 1;
        const block = Math.max(1, Math.round(pixel * dpr)) / dpr; // px per block
        const s = size / block;                                  // font size in blocks
        const font = `400 ${s}px ${FACE}`;

        document.fonts.load(font).then(() => {
            const c = ref.current;
            const ctx = c?.getContext('2d', { willReadFrequently: true });
            if (cancelled || !c || !ctx) return;

            ctx.font = font;
            const pad = Math.ceil(s * 0.06);
            const w = Math.ceil(ctx.measureText(text).width + pad * 2);
            const h = Math.ceil(s * 1.08);
            c.width = w;
            c.height = h;

            ctx.font = font; // resizing resets the canvas state
            ctx.fillStyle = '#000';
            ctx.fillText(text, pad, Math.round(s * 0.86));

            // keep a block if about 40% of it is ink
            const img = ctx.getImageData(0, 0, w, h);
            const d = img.data;
            const ink = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
            for (let i = 0; i < d.length; i += 4) {
                const on = d[i + 3] > 100;
                d[i] = ink[0]; d[i + 1] = ink[1]; d[i + 2] = ink[2];
                d[i + 3] = on ? 255 : 0;
            }
            ctx.putImageData(img, 0, 0);
            c.style.width = `${w * block}px`;
            c.style.height = `${h * block}px`;
        });

        return () => { cancelled = true; };
    }, [text, size, pixel, color]);

    return (
        <Tag className={`leading-none ${className}`}>
            <span className="sr-only">{text}</span>
            <canvas ref={ref} aria-hidden="true" className="block max-w-full" style={{ imageRendering: 'pixelated', height: size * 1.08 }} />
        </Tag>
    );
}
