import { describe, expect, it } from 'vitest';
import { beamSearch, beamSearchScored, isLooping, topK, type StepFn } from './decode';

describe('isLooping', () => {
    it('spots a short cycle repeated at the tail', () => {
        expect(isLooping([5, 9, 9, 9, 9])).toBe(true);
        expect(isLooping([1, 2, 7, 3, 7, 3, 7, 3, 7, 3])).toBe(true);
        expect(isLooping([1, 1640, 119, 1640, 119, 1640, 119, 1640, 119])).toBe(true);
    });

    it('leaves ordinary sequences alone', () => {
        expect(isLooping([1178, 5214, 134])).toBe(false);
        expect(isLooping([7, 3, 7, 3, 7, 3])).toBe(false);
        expect(isLooping([1, 1, 1])).toBe(false);
    });
});

describe('topK', () => {
    it('returns the best tokens of the row as normalised log probabilities', () => {
        const logits = [9, 9, 9, /* row */ Math.log(1), Math.log(2), Math.log(5), Math.log(2)];
        const top = topK(logits, 3, 4, 2);
        expect(top.map(([t]) => t)).toEqual([2, 1]);
        expect(Math.exp(top[0][1])).toBeCloseTo(0.5);
        expect(Math.exp(top[1][1])).toBeCloseTo(0.2);
    });
});

// a toy model: a table from the current sequence (joined) to next-token probabilities
const VOCAB = 5, START = 0, EOS = 4;
function toyModel(table: Record<string, number[]>): StepFn {
    return async (seqs) => {
        const len = seqs[0].length;
        const data = new Float32Array(seqs.length * len * VOCAB).fill(-30);
        seqs.forEach((s, b) => {
            const probs = table[s.join(',')] ?? [0, 0, 0, 0, 1];
            probs.forEach((p, t) => { data[(b * len + len - 1) * VOCAB + t] = Math.log(Math.max(p, 1e-9)); });
        });
        return { data, vocab: VOCAB };
    };
}

describe('beamSearch', () => {
    // greedy takes 1 (0.6) and is then stuck with a weak continuation;
    // the path through 2 (0.4) is better overall
    const table = {
        '0': [0, 0.6, 0.4, 0, 0],
        '0,1': [0, 0.3, 0.3, 0.4, 0],
        '0,1,3': [0, 0, 0, 0, 1],
        '0,2': [0, 0, 0, 0.95, 0.05],
        '0,2,3': [0, 0, 0, 0, 1],
    };

    it('greedy follows the locally best token and stops at the end token', async () => {
        expect(await beamSearch(toyModel(table), { start: START, eos: EOS, beams: 1, maxTokens: 10 })).toEqual([1, 3]);
    });

    it('a wider beam finds the better complete sequence', async () => {
        expect(await beamSearch(toyModel(table), { start: START, eos: EOS, beams: 3, maxTokens: 10 })).toEqual([2, 3]);
    });

    it('reports lower confidence for a shakier reading', async () => {
        const sure = await beamSearchScored(toyModel(table), { start: START, eos: EOS, beams: 1, maxTokens: 10 });
        const shaky = await beamSearchScored(toyModel({ '0': [0, 0.4, 0.3, 0.3, 0], '0,1': [0, 0, 0, 0, 1] }), { start: START, eos: EOS, beams: 1, maxTokens: 10 });
        expect(sure.confidence).toBeLessThanOrEqual(0);
        expect(shaky.confidence).toBeLessThan(0);
        expect(sure.ids).toEqual([1, 3]);
    });

    it('stops at the token limit and returns the best partial reading', async () => {
        const forever = toyModel({});
        const loop: StepFn = async (seqs) => {
            const r = await forever(seqs);
            const len = seqs[0].length;
            const data = new Float32Array(r.data as Float32Array);
            seqs.forEach((_, b) => { data[(b * len + len - 1) * VOCAB + EOS] = -30; data[(b * len + len - 1) * VOCAB + 1 + (len % 3)] = 0; });
            return { data, vocab: VOCAB };
        };
        const out = await beamSearch(loop, { start: START, eos: EOS, beams: 2, maxTokens: 5 });
        expect(out.length).toBeGreaterThan(0);
        expect(out.length).toBeLessThanOrEqual(5);
    });
});
