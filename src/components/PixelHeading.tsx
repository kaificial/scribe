import { useEffect, useRef } from 'react';

const FACE = 'Gloock';
const INK: [number, number, number] = [0x1c, 0x1b, 0x19];
const COVERAGE = 70; // alpha a block needs to count as ink (about 27%), low enough to keep the serif hairlines

interface Props {
    text: string;
    // rendered size in px
    size: number;
    // block size in px, snapped to whole device pixels
    pixel: number;
    // vertical scale, 1 is natural proportions
    squish?: number;
    className?: string;
}

// serif drawn small on a canvas, thresholded and scaled up with nearest-neighbour
// the text stays in the dom for screen readers, search and copy
export function PixelHeading({ text, size, pixel, squish = 1, className = '' }: Props) {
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
            const h = Math.ceil(s * 1.08 * squish);
            c.width = w;
            c.height = h;

            ctx.setTransform(1, 0, 0, squish, 0, 0); // squash vertically before thresholding so blocks stay square
            ctx.font = font; // resizing resets the canvas state
            ctx.fillStyle = '#000';
            ctx.fillText(text, pad, Math.round(s * 0.86));

            // hard-edge every block: solid ink or nothing
            const img = ctx.getImageData(0, 0, w, h);
            const d = img.data;
            for (let i = 0; i < d.length; i += 4) {
                d.set(INK, i);
                d[i + 3] = d[i + 3] > COVERAGE ? 255 : 0;
            }
            ctx.putImageData(img, 0, 0);
            c.style.width = `${w * block}px`;
            c.style.height = `${h * block}px`;
        });

        return () => { cancelled = true; };
    }, [text, size, pixel, squish]);

    return (
        <h1 className={`leading-none ${className}`}>
            <span className="sr-only">{text}</span>
            <canvas ref={ref} aria-hidden="true" className="block max-w-full" style={{ imageRendering: 'pixelated', height: size * 1.08 * squish }} />
        </h1>
    );
}
