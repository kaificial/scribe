import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useSketch } from './useSketch';
import type { Stroke } from '../utils/sketch';

const s = (x: number, erase = false): Stroke => ({ points: [{ x, y: 0 }], size: 4, erase });

describe('useSketch', () => {
    it('starts empty with nothing to undo or redo', () => {
        const { result } = renderHook(() => useSketch());
        expect(result.current.strokes).toEqual([]);
        expect(result.current.inked).toBe(false);
        expect(result.current.canUndo).toBe(false);
        expect(result.current.canRedo).toBe(false);
    });

    it('undoes and redoes strokes in order', () => {
        const { result } = renderHook(() => useSketch());
        act(() => result.current.add(s(1)));
        act(() => result.current.add(s(2)));
        act(() => result.current.undo());
        expect(result.current.strokes).toEqual([s(1)]);
        expect(result.current.canRedo).toBe(true);
        act(() => result.current.redo());
        expect(result.current.strokes).toEqual([s(1), s(2)]);
        expect(result.current.canRedo).toBe(false);
    });

    it('drawing after an undo drops the redo branch', () => {
        const { result } = renderHook(() => useSketch());
        act(() => result.current.add(s(1)));
        act(() => result.current.undo());
        act(() => result.current.add(s(3)));
        expect(result.current.canRedo).toBe(false);
        expect(result.current.strokes).toEqual([s(3)]);
    });

    it('clear can be undone', () => {
        const { result } = renderHook(() => useSketch());
        act(() => result.current.add(s(1)));
        act(() => result.current.clear());
        expect(result.current.strokes).toEqual([]);
        expect(result.current.inked).toBe(false);
        act(() => result.current.undo());
        expect(result.current.strokes).toEqual([s(1)]);
    });

    it('clearing an empty board adds nothing to the history', () => {
        const { result } = renderHook(() => useSketch());
        act(() => result.current.clear());
        expect(result.current.canUndo).toBe(false);
    });

    it('counts only pen strokes as ink', () => {
        const { result } = renderHook(() => useSketch());
        act(() => result.current.add(s(1, true)));
        expect(result.current.inked).toBe(false);
    });
});
