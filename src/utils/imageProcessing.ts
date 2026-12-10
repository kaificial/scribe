// pure pixel/geometry math used to prep a drawing before it's sent off for recognition

// thresholds pixels to pure black/white in place, based on luminance
export function thresholdPixels(data: Uint8ClampedArray, threshold = 180): void {
    for (let i = 0; i < data.length; i += 4) {
        const luminance = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        const v = luminance < threshold ? 0 : 255;
        data[i] = v; data[i + 1] = v; data[i + 2] = v;
    }
}

export interface BoundingBox {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
}

export interface PixelBuffer {
    data: Uint8ClampedArray;
    width: number;
    height: number;
}

// tight bounding box of the dark (ink) pixels of an opaque image such as a photo or screenshot.
// a few stray dark pixels per row or column, like specks or a scanner edge, aren't enough to count
export function findInkBoundingBox(image: PixelBuffer, threshold = 128, minPerLine = 2): BoundingBox | null {
    const { data, width, height } = image;
    const rows = new Uint32Array(height), cols = new Uint32Array(width);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const i = (y * width + x) * 4;
            if (data[i + 3] > 0 && 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2] < threshold) { rows[y]++; cols[x]++; }
        }
    }
    const first = (a: Uint32Array) => a.findIndex((n) => n >= minPerLine);
    const last = (a: Uint32Array) => a.length - 1 - [...a].reverse().findIndex((n) => n >= minPerLine);
    const minY = first(rows), minX = first(cols);
    if (minY < 0 || minX < 0) return null;
    return { minX, minY, maxX: last(cols) + 1, maxY: last(rows) + 1 };
}

// scales width/height down to fit within maxDim, preserving aspect ratio; leaves untouched if already within bounds
export function computeScaledDimensions(width: number, height: number, maxDim: number): { width: number; height: number } {
    if (width <= maxDim && height <= maxDim) {
        return { width, height };
    }
    const ratio = Math.min(maxDim / width, maxDim / height);
    return {
        width: Math.floor(width * ratio),
        height: Math.floor(height * ratio),
    };
}
