import * as ort from 'onnxruntime-web';
import { AutoProcessor, AutoTokenizer, RawImage, env, type Processor, type PreTrainedTokenizer } from '@huggingface/transformers';
import { sanitizeLatex } from './sanitizeLatex';
import { beamSearch } from './decode';
import { tidyLatex } from './tidyLatex';

// trocr-base-handwritten fine-tuned on google's mathwriting set (500k+ handwritten equations).
// it was exported without a kv cache (no decoder_model_merged), which transformers.js can't load,
// so the two onnx graphs run directly on onnx runtime and transformers.js only does the
// image preprocessing and the tokenizer
const MODEL = 'onnx-community/latex_finetuned-ONNX';
const ONNX_URL = `https://huggingface.co/${MODEL}/resolve/main/onnx/`;
// int8, about 390 MB. measured against the alternatives in this export: the 4-bit (q4f16) build
// produces garbage, and int8 on the webgpu backend is far slower than multithreaded wasm
const FILES = ['encoder_model_quantized.onnx', 'decoder_model_quantized.onnx'];
const CACHE = 'scribe-models-v1';

// from the model's generation_config.json: decoding starts and stops on </s>
const START = 2, EOS = 2;
const MAX_TOKENS = 128;
// beam search keeps the 3 best readings alive instead of committing to each token as it goes.
// on 50 handwritten test equations it cut the character error rate from 22% to 19%, at about
// 2.4x the decoding time (the beams run as one batch, so it costs less than 3x)
const BEAMS = 3;

env.allowLocalModels = false;
// the wasm runtime comes from the cdn copy matching the installed version
ort.env.wasm.wasmPaths = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ort.env.versions.web}/dist/`;
// threads need cross-origin isolation (the coop/coep headers in vite.config.ts and vercel.json);
// without it this quietly runs single-threaded, about 4x slower
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(8, navigator.hardwareConcurrency || 4) : 1;

interface Loaded {
    encoder: ort.InferenceSession;
    decoder: ort.InferenceSession;
    processor: Processor;
    tokenizer: PreTrainedTokenizer;
}
let loaded: Loaded | null = null;
let loading: Promise<Loaded> | null = null;

const post = (msg: Record<string, unknown>) => self.postMessage(msg);

// downloads the files in parallel with one combined progress figure, kept in the cache api
async function fetchAll(names: string[]): Promise<ArrayBuffer[]> {
    const cache = await caches.open(CACHE).catch(() => null);
    const done = names.map(() => 0), total = names.map(() => 0);
    const report = () => {
        const t = total.reduce((a, b) => a + b, 0);
        if (t) post({ status: 'download_progress', progress: (100 * done.reduce((a, b) => a + b, 0)) / t });
    };

    return Promise.all(names.map(async (name, i) => {
        const url = ONNX_URL + name;
        const hit = await cache?.match(url);
        if (hit) return hit.arrayBuffer();

        const res = await fetch(url);
        if (!res.ok || !res.body) throw new Error(`Could not download ${name} (${res.status})`);
        total[i] = Number(res.headers.get('content-length')) || 0;
        const reader = res.body.getReader();
        const chunks: Uint8Array[] = [];
        for (;;) {
            const { done: end, value } = await reader.read();
            if (end) break;
            chunks.push(value);
            done[i] += value.length;
            report();
        }
        const blob = new Blob(chunks);
        await cache?.put(url, new Response(blob)).catch(() => { /* storage full: just don't cache */ });
        return blob.arrayBuffer();
    }));
}

async function load(): Promise<Loaded> {
    const [processor, tokenizer, [enc, dec]] = await Promise.all([
        AutoProcessor.from_pretrained(MODEL),
        AutoTokenizer.from_pretrained(MODEL),
        fetchAll(FILES),
    ]);
    const opts: ort.InferenceSession.SessionOptions = { executionProviders: ['wasm'] };
    const [encoder, decoder] = await Promise.all([
        ort.InferenceSession.create(enc, opts),
        ort.InferenceSession.create(dec, opts),
    ]);
    return { encoder, decoder, processor, tokenizer };
}

const init = async () => {
    if (loaded) return loaded;
    loading ??= load().catch((err) => { loading = null; throw err; });
    loaded = await loading;
    return loaded;
};

async function recognise(m: Loaded, image: string): Promise<string> {
    const { pixel_values } = await m.processor(await RawImage.fromURL(image));
    const encoded = await m.encoder.run({
        [m.encoder.inputNames[0]]: new ort.Tensor('float32', pixel_values.data as Float32Array, pixel_values.dims),
    });
    const hidden = encoded[m.encoder.outputNames[0]];

    const idsName = m.decoder.inputNames.find((n: string) => n.includes('input_ids')) ?? 'input_ids';
    const hiddenName = m.decoder.inputNames.find((n: string) => n.includes('encoder_hidden_states')) ?? 'encoder_hidden_states';

    // the encoder output, repeated once per beam (built lazily per batch size)
    const perBatch = new Map<number, ort.Tensor>([[1, hidden]]);
    const hiddenFor = (n: number) => {
        let t = perBatch.get(n);
        if (!t) {
            const one = hidden.data as Float32Array;
            const data = new Float32Array(one.length * n);
            for (let i = 0; i < n; i++) data.set(one, i * one.length);
            t = new ort.Tensor('float32', data, [n, ...hidden.dims.slice(1)]);
            perBatch.set(n, t);
        }
        return t;
    };

    // no kv cache in this export, so each step feeds the whole sequence; fine for one equation
    const ids = await beamSearch(async (seqs) => {
        const out = await m.decoder.run({
            [idsName]: new ort.Tensor('int64', BigInt64Array.from(seqs.flat(), BigInt), [seqs.length, seqs[0].length]),
            [hiddenName]: hiddenFor(seqs.length),
        });
        const logits = out[m.decoder.outputNames[0]];
        return { data: logits.data as Float32Array, vocab: logits.dims[2] };
    }, { start: START, eos: EOS, beams: BEAMS, maxTokens: MAX_TOKENS });

    return m.tokenizer.decode(ids, { skip_special_tokens: true });
}

const errorMessage = (err: unknown) => (err instanceof Error ? err.message : String(err));

// messages in: { type: 'init' | 'process', id, image? }
// messages out: { status: 'download_progress', progress } while downloading,
// then { status: 'success', id, result } or { status: 'error', id, message }
self.onmessage = async ({ data: { type, id, image } }) => {
    try {
        const model = await init();
        const result = type === 'process' ? tidyLatex(sanitizeLatex(await recognise(model, image))) : undefined;
        post({ status: 'success', id, result });
    } catch (err) {
        post({ status: 'error', id, message: errorMessage(err) });
    }
};
