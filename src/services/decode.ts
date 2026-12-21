// decoding for an encoder-decoder model run by hand: beam search over a step function,
// plus a guard against the repetition loops these models fall into on bad input

// true when the tail of the sequence is one short cycle (1 to 4 tokens) repeated at least `times` times,
// the signature of a model that has lost the plot and would otherwise run to the token limit
export function isLooping(ids: number[], times = 4): boolean {
    for (let cycle = 1; cycle <= 4; cycle++) {
        const span = cycle * times;
        if (ids.length < span) continue;
        const tail = ids.slice(-span);
        if (tail.every((t, i) => t === tail[i % cycle])) return true;
    }
    return false;
}

// the k most likely tokens in one row of logits, as [token, log probability], best first
export function topK(logits: ArrayLike<number>, offset: number, vocab: number, k: number): Array<[number, number]> {
    let max = -Infinity;
    for (let i = 0; i < vocab; i++) if (logits[offset + i] > max) max = logits[offset + i];
    let sum = 0;
    for (let i = 0; i < vocab; i++) sum += Math.exp(logits[offset + i] - max);
    const logZ = max + Math.log(sum);

    const best: Array<[number, number]> = [];
    for (let i = 0; i < vocab; i++) {
        const v = logits[offset + i];
        if (best.length === k && v <= best[k - 1][1]) continue;
        let j = Math.min(best.length, k - 1);
        while (j > 0 && best[j - 1][1] < v) j--;
        best.splice(j, 0, [i, v]);
        if (best.length > k) best.pop();
    }
    return best.map(([t, v]) => [t, v - logZ]);
}

// runs the decoder on a batch of equal-length sequences; returns logits shaped [batch, length, vocab]
export type StepFn = (seqs: number[][]) => Promise<{ data: ArrayLike<number>; vocab: number }>;

export interface BeamOptions {
    start: number;
    eos: number;
    beams: number;
    maxTokens: number;
    // > 1 favours longer readings, < 1 shorter ones; scores are divided by length ** lengthPenalty
    lengthPenalty?: number;
}

interface Beam { ids: number[]; score: number; len: number }

// beam search without a kv cache: every step re-runs the decoder on each live beam.
// returns the generated token ids, without the start token or the end token
export async function beamSearch(step: StepFn, o: BeamOptions): Promise<number[]> {
    return (await beamSearchScored(step, o)).ids;
}

// same search, also returning the winner's mean log probability per token (closer to 0 = more sure)
export async function beamSearchScored(step: StepFn, o: BeamOptions): Promise<{ ids: number[]; confidence: number }> {
    const lp = o.lengthPenalty ?? 1;
    const norm = (b: Beam) => b.score / Math.pow(Math.max(1, b.len), lp);
    let alive: Beam[] = [{ ids: [o.start], score: 0, len: 0 }];
    const done: Beam[] = [];

    for (let t = 0; t < o.maxTokens && alive.length; t++) {
        const { data, vocab } = await step(alive.map((b) => b.ids));
        const len = alive[0].ids.length;
        const candidates: Beam[] = [];
        alive.forEach((b, i) => {
            for (const [tok, logp] of topK(data, (i * len + len - 1) * vocab, vocab, o.beams + 1)) {
                candidates.push({ ids: [...b.ids, tok], score: b.score + logp, len: b.len + 1 });
            }
        });
        candidates.sort((a, b) => b.score - a.score);

        const next: Beam[] = [];
        for (const c of candidates) {
            if (c.ids[c.ids.length - 1] === o.eos) done.push({ ...c, ids: c.ids.slice(0, -1) });
            else if (!isLooping(c.ids)) next.push(c);
            if (next.length === o.beams) break;
        }
        alive = next;

        // greedy stops at the first end token; wider searches stop once nothing alive can win
        if (o.beams === 1 && done.length) break;
        if (done.length >= o.beams) {
            const bestDone = Math.max(...done.map(norm));
            if (!alive.length || bestDone >= Math.max(...alive.map(norm))) break;
        }
    }

    const pool = done.length ? done : alive;
    pool.sort((a, b) => norm(b) - norm(a));
    return { ids: pool[0]?.ids.slice(1) ?? [], confidence: pool[0] ? norm(pool[0]) : -Infinity };
}
