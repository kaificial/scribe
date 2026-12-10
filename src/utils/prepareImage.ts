// turns a drawing or an uploaded picture into the image a recogniser gets

import { computeScaledDimensions, findInkBoundingBox, thresholdPixels } from './imageProcessing';
import { drawStrokes, strokeBounds, type Stroke } from './sketch';

// the local model was trained on MathWriting renders: the ink cropped tight, about 500px across,
// with strokes around 3px wide. measured on 50 handwritten test equations, handing it a small drawing
// with a wide margin doubled its error rate, so every image is brought to that shape first
const INK_BOX = 480;    // the ink fits inside this, scaled up or down
const INK_MARGIN = 16;  // white border around it
const INK_PEN = 3;      // pen width once scaled, in output pixels
const MAX_UPLOAD = 512; // uploads are downscaled to this before anything else, to keep payloads small

// a white canvas holding `w` x `h` of content inside the margin
function inkCanvas(w: number, h: number) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w + INK_MARGIN * 2));
    canvas.height = Math.max(1, Math.round(h + INK_MARGIN * 2));
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    return { canvas, ctx };
}

function loadImage(dataUrl: string): Promise<HTMLImageElement | null> {
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = dataUrl;
    });
}

// downscales an upload (never upscales), flattened onto white
export async function shrinkUpload(dataUrl: string): Promise<string> {
    const img = await loadImage(dataUrl);
    if (!img) return dataUrl;
    const { width, height } = computeScaledDimensions(img.width, img.height, MAX_UPLOAD);
    if (width === img.width && height === img.height) return dataUrl;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/png');
}

// photos and screenshots: threshold to black and white, crop to the ink, scale to the training size
export async function normalizeUpload(dataUrl: string): Promise<string> {
    const img = await loadImage(dataUrl);
    if (!img) return dataUrl;

    const src = inkCanvas(img.width - INK_MARGIN * 2, img.height - INK_MARGIN * 2);
    src.ctx.drawImage(img, 0, 0);
    const pixels = src.ctx.getImageData(0, 0, src.canvas.width, src.canvas.height);
    thresholdPixels(pixels.data);
    src.ctx.putImageData(pixels, 0, 0);

    const box = findInkBoundingBox(pixels);
    if (!box) return dataUrl;
    const w = box.maxX - box.minX, h = box.maxY - box.minY;
    const k = INK_BOX / Math.max(w, h);
    const out = inkCanvas(w * k, h * k);
    out.ctx.imageSmoothingQuality = 'high';
    out.ctx.drawImage(src.canvas, box.minX, box.minY, w, h, INK_MARGIN, INK_MARGIN, w * k, h * k);
    return out.canvas.toDataURL('image/png');
}

// drawings: re-render the strokes straight at the training size with a fixed pen width,
// so how big you drew and which pen size you picked stop mattering
export function rasterizeStrokes(strokes: Stroke[]): string | null {
    const box = strokeBounds(strokes);
    if (!box) return null;
    const w = Math.max(1, box.maxX - box.minX), h = Math.max(1, box.maxY - box.minY);
    const k = INK_BOX / Math.max(w, h);

    const ink = inkCanvas(w * k, h * k);
    ink.ctx.setTransform(k, 0, 0, k, INK_MARGIN - box.minX * k, INK_MARGIN - box.minY * k);
    drawStrokes(ink.ctx, strokes, INK_PEN / k);

    // the eraser leaves transparent holes: flatten onto white
    const flat = inkCanvas(w * k, h * k);
    flat.ctx.drawImage(ink.canvas, 0, 0);
    return flat.canvas.toDataURL('image/png');
}
