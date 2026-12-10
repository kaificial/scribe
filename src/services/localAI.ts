// talks to the local model in its web worker: one shared worker, requests matched to replies by id

interface Pending {
    resolve: (value: string) => void;
    reject: (reason: Error) => void;
}

let worker: Worker | null = null;
let onProgress: (percent: number) => void = () => {};
// shared so concurrent and repeated init calls wait on the same load
let ready: Promise<void> | null = null;
const pending = new Map<string, Pending>();

function getWorker(): Worker {
    if (worker) return worker;
    worker = new Worker(new URL('./ocr-worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
        const { status, id, result, message, progress } = data;
        if (status === 'download_progress') onProgress(progress);

        const request = id && pending.get(id);
        if (!request) return;
        pending.delete(id);
        if (status === 'error') request.reject(new Error(message));
        else request.resolve(result);
    };
    return worker;
}

function request(message: Record<string, unknown>): Promise<string> {
    return new Promise((resolve, reject) => {
        const id = crypto.randomUUID();
        pending.set(id, { resolve, reject });
        getWorker().postMessage({ ...message, id });
    });
}

// resolves once the model is loaded. callers await it before converting, so a conversion never
// races the first download into loading the model twice; a failed load can be retried
export function initLocalAI(progress?: (percent: number) => void): Promise<void> {
    if (progress) onProgress = progress;
    ready ??= request({ type: 'init' }).then(
        () => undefined,
        (err) => { ready = null; throw err; },
    );
    return ready;
}

export const convertImageLocally = (image: string): Promise<string> => request({ type: 'process', image });
