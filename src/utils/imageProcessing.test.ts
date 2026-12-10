import { describe, it, expect } from 'vitest';
import { thresholdPixels, findInkBoundingBox, computeScaledDimensions } from './imageProcessing';

describe('thresholdPixels', () => {
    it('turns dark pixels pure black and light pixels pure white', () => {
        // one dark gray pixel (luminance well under 180), one light gray pixel (over 180)
        const data = new Uint8ClampedArray([20, 20, 20, 255, 220, 220, 220, 255]);
        thresholdPixels(data);
        expect([data[0], data[1], data[2]]).toEqual([0, 0, 0]);
        expect([data[4], data[5], data[6]]).toEqual([255, 255, 255]);
    });

    it('leaves the alpha channel untouched', () => {
        const data = new Uint8ClampedArray([0, 0, 0, 128]);
        thresholdPixels(data);
        expect(data[3]).toBe(128);
    });

    it('respects a custom threshold', () => {
        // luminance ~150: below a threshold of 200, at/above a threshold of 100
        const data = new Uint8ClampedArray([150, 150, 150, 255]);
        thresholdPixels(data, 200);
        expect(data[0]).toBe(0);

        const data2 = new Uint8ClampedArray([150, 150, 150, 255]);
        thresholdPixels(data2, 100);
        expect(data2[0]).toBe(255);
    });
});

describe('computeScaledDimensions', () => {
    it('leaves dimensions unchanged when already within maxDim', () => {
        expect(computeScaledDimensions(300, 200, 512)).toEqual({ width: 300, height: 200 });
    });

    it('leaves dimensions unchanged when exactly at maxDim', () => {
        expect(computeScaledDimensions(512, 512, 512)).toEqual({ width: 512, height: 512 });
    });

    it('downscales the larger dimension to maxDim, preserving aspect ratio', () => {
        // 1024x512 -> should scale by 0.5 to 512x256
        expect(computeScaledDimensions(1024, 512, 512)).toEqual({ width: 512, height: 256 });
    });

    it('downscales a portrait image correctly', () => {
        // 400x2000 -> ratio 512/2000 = 0.256 -> width = floor(400*0.256) = 102
        expect(computeScaledDimensions(400, 2000, 512)).toEqual({ width: 102, height: 512 });
    });
});

describe('findInkBoundingBox', () => {
    // an opaque white image with dark pixels at the given points
    const image = (w: number, h: number, dark: Array<[number, number]>) => {
        const data = new Uint8ClampedArray(w * h * 4).fill(255);
        for (const [x, y] of dark) data.set([0, 0, 0, 255], (y * w + x) * 4);
        return { data, width: w, height: h };
    };

    it('finds the ink in an opaque image', () => {
        const ink: Array<[number, number]> = [];
        for (let x = 3; x <= 8; x++) { ink.push([x, 4]); ink.push([x, 6]); }
        expect(findInkBoundingBox(image(20, 10, ink))).toEqual({ minX: 3, minY: 4, maxX: 9, maxY: 7 });
    });

    it('ignores a lone speck', () => {
        const ink: Array<[number, number]> = [[0, 0]];
        for (let x = 3; x <= 8; x++) { ink.push([x, 4]); ink.push([x, 5]); }
        expect(findInkBoundingBox(image(20, 10, ink))).toEqual({ minX: 3, minY: 4, maxX: 9, maxY: 6 });
    });

    it('returns null for a blank page', () => {
        expect(findInkBoundingBox(image(5, 5, []))).toBeNull();
    });
});
