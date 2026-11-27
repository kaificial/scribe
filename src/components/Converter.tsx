import { useEffect, useRef, useState } from 'react';
import katex from 'katex';
import { useOcrWorker } from '../hooks/useOcrWorker';
import { useCanvasHistory } from '../hooks/useCanvasHistory';
import { useImageInput } from '../hooks/useImageInput';
import { useWebGPU } from '../hooks/useWebGPU';
import type { HistoryItem, ProcessingMode } from '../types';
import { thresholdPixels, findContentBoundingBox, computeScaledDimensions } from '../utils/imageProcessing';
import { Canvas } from './Canvas';
import { ConfirmDialog } from './ConfirmDialog';

type Phase = 'idle' | 'processing' | 'result';
const MAX_DIM = 512;

const MODE_NOTE: Record<ProcessingMode, string> = {
    local: 'Private. Runs in your browser, and the first run downloads the model.',
    cloud: 'Fast on any device. The image is sent to Claude over HTTPS.',
};

// strip math delimiters so katex gets the bare expression
function stripMathDelimiters(latex: string) {
    return latex
        .replace(/^(\$\$|\$|\\\[|\\\()/, '')
        .replace(/(\$\$|\$|\\\]|\\\))$/, '')
        .trim();
}

// downscale to keep the payload small
function resizeImage(dataUrl: string, maxDim = MAX_DIM): Promise<string> {
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
            const { width, height } = computeScaledDimensions(img.width, img.height, maxDim);
            if (width === img.width && height === img.height) return resolve(dataUrl);
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) return resolve(dataUrl);
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, width, height);
            ctx.drawImage(img, 0, 0, width, height);
            resolve(canvas.toDataURL('image/png'));
        };
        img.src = dataUrl;
    });
}

// crop to the ink, scale to MAX_DIM, then threshold to black and white
function cropDrawing(canvas: HTMLCanvasElement): string | null {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    const bbox = findContentBoundingBox(ctx.getImageData(0, 0, canvas.width, canvas.height), 40);
    if (!bbox) return null;
    const cw = bbox.maxX - bbox.minX, ch = bbox.maxY - bbox.minY;
    const { width, height } = computeScaledDimensions(cw, ch, MAX_DIM);
    const out = document.createElement('canvas');
    out.width = width; out.height = height;
    const o = out.getContext('2d', { willReadFrequently: true });
    if (!o) return null;
    o.fillStyle = '#FFFFFF';
    o.fillRect(0, 0, width, height);
    o.drawImage(canvas, bbox.minX, bbox.minY, cw, ch, 0, 0, width, height);
    const data = o.getImageData(0, 0, width, height);
    thresholdPixels(data.data);
    o.putImageData(data, 0, 0);
    return out.toDataURL('image/png');
}

function hasInk(canvas: HTMLCanvasElement | null) {
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (!canvas || !ctx) return false;
    const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    for (let i = 3; i < d.length; i += 16) if (d[i] > 0) return true;
    return false;
}

// ask once per mode before its first run
const confirmedKey = (mode: ProcessingMode) => `scribe:confirmed:${mode}`;
function isConfirmed(mode: ProcessingMode) {
    try { return localStorage.getItem(confirmedKey(mode)) === '1'; } catch { return false; }
}
function rememberConfirmed(mode: ProcessingMode) {
    try { localStorage.setItem(confirmedKey(mode), '1'); } catch { /* private mode: ask again */ }
}

interface Props {
    onConverted: (item: HistoryItem) => void;
}

export function Converter({ onConverted }: Props) {
    const webgpu = useWebGPU();
    const [mode, setMode] = useState<ProcessingMode>('local');
    useEffect(() => {
        if (!webgpu.loading && !webgpu.supported) setMode('cloud');
    }, [webgpu.loading, webgpu.supported]);
    const localUnavailable = webgpu.supported === false;

    const ocr = useOcrWorker(mode);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const canvasHistory = useCanvasHistory(canvasRef);
    // snapshot the blank sheet so the first stroke can be undone
    const primed = useRef(false);

    const [phase, setPhase] = useState<Phase>('idle');
    const [latex, setLatex] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [isEraser, setIsEraser] = useState(false);
    const [strokeSize, setStrokeSize] = useState(4);
    const [inked, setInked] = useState(false);
    const [elapsed, setElapsed] = useState<number | null>(null);
    const [upload, setUpload] = useState<string | null>(null);
    const [pending, setPending] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);

    const busy = phase === 'processing';
    const ready = (inked || upload !== null) && !busy;

    const onImage = async (dataUrl: string) => {
        if (busy) return;
        setError(null);
        setUpload(await resizeImage(dataUrl));
    };
    const imageInput = useImageInput(onImage);
    const onDropFile = (file: File) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === 'string' && onImage(reader.result);
        reader.readAsDataURL(file);
    };

    const clear = () => {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d', { willReadFrequently: true });
        if (canvas && ctx) {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            canvasHistory.save();
        }
        if (imageInput.fileInputRef.current) imageInput.fileInputRef.current.value = '';
        setUpload(null);
        setInked(false);
        setError(null);
    };

    const undo = () => { canvasHistory.undo(); setInked(hasInk(canvasRef.current)); };
    const redo = () => { canvasHistory.redo(); setInked(hasInk(canvasRef.current)); };

    const run = async (image: string) => {
        setPending(null);
        setPhase('processing');
        setError(null);
        setLatex('');
        const t0 = performance.now();
        try {
            // load the local model first so the request doesn't race the download
            if (mode === 'local') await ocr.init();
            const result = await ocr.convert(image);
            setElapsed((performance.now() - t0) / 1000);
            setLatex(result);
            setPhase('result');
            if (result && !result.includes('failed') && !result.includes('unclear')) {
                onConverted({ id: crypto.randomUUID(), latex: result, timestamp: Date.now(), image });
            }
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : String(err));
            setPhase('idle');
        }
    };

    const convert = () => {
        const image = upload ?? (canvasRef.current ? cropDrawing(canvasRef.current) : null);
        if (!image) { setError('Draw something first, or add an image.'); return; }
        if (isConfirmed(mode)) run(image);
        else setPending(image);
    };

    const previewRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const el = previewRef.current;
        if (!el) return;
        const expr = stripMathDelimiters(latex);
        if (expr) katex.render(expr, el, { throwOnError: false, displayMode: true });
        else el.textContent = '';
    }, [latex, phase]);

    const copy = async () => {
        await navigator.clipboard.writeText(latex);
        setCopied(true);
        setTimeout(() => setCopied(false), 1400);
    };

    const downloading = mode === 'local' && ocr.progress > 0 && ocr.progress < 100;

    return (
        <section id="convert" className="scroll-mt-24" aria-labelledby="convert-title">
            {/* header */}
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <h2 id="convert-title" className="text-[15px] font-medium">Convert</h2>
                <div className="flex items-center gap-3 text-[13px]">
                    <span className="text-muted">Run on</span>
                    <div className="seg-group" role="group" aria-label="Where to run">
                        <button
                            aria-pressed={mode === 'local'}
                            disabled={localUnavailable || busy}
                            title={localUnavailable ? 'WebGPU is not supported in this browser' : undefined}
                            onClick={() => setMode('local')}
                        >This device</button>
                        <button aria-pressed={mode === 'cloud'} disabled={busy} onClick={() => setMode('cloud')}>Cloud</button>
                    </div>
                </div>
            </div>
            <p className="mt-1.5 text-[13px] text-muted sm:text-right">
                {localUnavailable ? 'This browser doesn’t support WebGPU, so Scribe uses the cloud.' : MODE_NOTE[mode]}
            </p>

            {/* tools */}
            <div className="mt-5 mb-2.5 flex flex-wrap items-center justify-between gap-x-5 gap-y-2 text-[13px]">
                <div className="flex items-center gap-5">
                    <div className="seg-group" role="group" aria-label="Tool">
                        <button aria-pressed={!isEraser} onClick={() => setIsEraser(false)}>Pen</button>
                        <button aria-pressed={isEraser} onClick={() => setIsEraser(true)}>Eraser</button>
                    </div>
                    <label className="flex items-center gap-2.5 text-muted">
                        Size
                        <input
                            type="range" min={1} max={20} value={strokeSize}
                            onChange={(e) => setStrokeSize(Number(e.target.value))}
                            className="range w-20"
                        />
                        <span className="w-4 text-ink tabular-nums">{strokeSize}</span>
                    </label>
                </div>
                <div className="flex items-center gap-4 text-muted">
                    <button className="link" onClick={undo} disabled={!canvasHistory.canUndo || !!upload}>Undo</button>
                    <button className="link" onClick={redo} disabled={!canvasHistory.canRedo || !!upload}>Redo</button>
                    <button className="link" onClick={clear} disabled={!inked && !upload}>Clear</button>
                </div>
            </div>

            {/* sheet */}
            <Canvas
                canvasRef={canvasRef}
                isEraser={isEraser}
                strokeSize={strokeSize}
                overlay={upload}
                empty={!inked}
                onStrokeStart={() => { if (!primed.current) { canvasHistory.save(); primed.current = true; } }}
                onStrokeEnd={() => { canvasHistory.save(); setInked(true); setError(null); }}
                onDropFile={onDropFile}
            />

            <div className="mt-3 flex items-center justify-between gap-4">
                <label className="link text-[13px] text-muted cursor-pointer">
                    <input ref={imageInput.fileInputRef} type="file" accept="image/*" className="sr-only" onChange={imageInput.onFileChange} />
                    {upload ? 'Choose a different image' : 'Upload an image instead'}
                </label>
                <button className="btn btn-lg" onClick={convert} disabled={!ready}>
                    {busy ? 'Converting…' : <>Convert to LaTeX <span aria-hidden="true">→</span></>}
                </button>
            </div>
            {error && <p className="mt-2 text-right text-[13px] text-[#a1402b]" role="alert">{error}</p>}

            {/* result */}
            <div className="mt-8 pt-5 border-t border-line text-[13px]">
                <div className="flex items-baseline justify-between">
                    <span className="text-muted">Result</span>
                    {phase === 'result' && elapsed !== null && <span className="text-faint tabular-nums">Converted in {elapsed.toFixed(1)} s</span>}
                </div>

                <div className={`mt-2.5 grid grid-cols-1 gap-4 ${phase === 'result' ? 'md:grid-cols-2' : ''}`}>
                    <div className="bg-sheet min-h-[132px] p-4 flex flex-col items-center justify-center text-center overflow-auto" aria-live="polite">
                        {phase === 'idle' && <span className="text-muted">Your equation will appear here.</span>}
                        {phase === 'processing' && (
                            <div className="w-full max-w-[320px]">
                                <span className="text-ink">{downloading ? 'Downloading the model…' : 'Reading your equation…'}</span>
                                <div className="mt-3 h-px w-full bg-line overflow-hidden">
                                    {downloading
                                        ? <div className="h-full bg-ink transition-[width]" style={{ width: `${ocr.progress}%` }} />
                                        : <div className="h-full w-1/3 bg-ink progress-sweep" />}
                                </div>
                                {downloading && <span className="mt-2 block text-faint tabular-nums">{Math.round(ocr.progress)}%, only needed once</span>}
                            </div>
                        )}
                        <div ref={previewRef} className={phase === 'result' ? 'text-ink text-[19px] max-w-full' : 'hidden'} />
                    </div>

                    {phase === 'result' && (
                        <div className="flex flex-col">
                            <textarea
                                value={latex}
                                onChange={(e) => setLatex(e.target.value)}
                                spellCheck={false}
                                aria-label="LaTeX, editable"
                                className="flex-1 min-h-[88px] w-full p-3 bg-transparent border border-line font-mono text-[12px] leading-relaxed text-ink resize-none focus:outline-none focus:border-ink/40"
                            />
                            <div className="mt-2 flex items-center justify-between gap-4">
                                <span className="text-faint">Edit the LaTeX and the preview follows.</span>
                                <button className="btn" onClick={copy}>{copied ? 'Copied ✓' : 'Copy LaTeX'}</button>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            <ConfirmDialog
                open={pending !== null}
                mode={mode}
                onConfirm={() => { rememberConfirmed(mode); if (pending) run(pending); }}
                onCancel={() => setPending(null)}
            />
        </section>
    );
}
