import { useEffect, useRef, useState } from 'react';
import katex from 'katex';
import { useOcrWorker } from '../hooks/useOcrWorker';
import { useSketch } from '../hooks/useSketch';
import { useImageInput } from '../hooks/useImageInput';
import { isRecognitionFailure, stripMathDelimiters } from '../services/sanitizeLatex';
import { normalizeUpload, rasterizeStrokes, shrinkUpload } from '../utils/prepareImage';
import type { HistoryItem, ProcessingMode } from '../types';
import { Canvas, type Tool } from './Canvas';
import { ConfirmDialog } from './ConfirmDialog';

type Phase = 'idle' | 'processing' | 'result';

const MODE_NOTE: Record<ProcessingMode, string> = {
    local: 'Private. Runs in your browser, and the first run downloads the model.',
    cloud: 'Fast on any device. The image is sent to Claude over HTTPS.',
};

const COPIED_FEEDBACK_MS = 1400;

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
    const [mode, setMode] = useState<ProcessingMode>('local');

    const ocr = useOcrWorker(mode);
    const sketch = useSketch();

    const [phase, setPhase] = useState<Phase>('idle');
    const [latex, setLatex] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [tool, setTool] = useState<Tool>('pen');
    const [strokeSize, setStrokeSize] = useState(4);
    const [elapsed, setElapsed] = useState<number | null>(null);
    const [upload, setUpload] = useState<string | null>(null);
    const [pending, setPending] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);

    const busy = phase === 'processing';
    const ready = (sketch.inked || upload !== null) && !busy;

    const imageInput = useImageInput(async (dataUrl) => {
        if (busy) return;
        setError(null);
        setUpload(await shrinkUpload(dataUrl));
    });

    const clear = () => {
        sketch.clear();
        imageInput.resetFileInput();
        setUpload(null);
        setError(null);
    };

    const run = async (image: string) => {
        setPending(null);
        setPhase('processing');
        setError(null);
        setLatex('');
        const t0 = performance.now();
        try {
            // load the local model first so the request doesn't race the download
            if (mode === 'local') await ocr.init();
            // the local model needs uploads in its training shape; drawings are rendered that way already
            const input = mode === 'local' && image === upload ? await normalizeUpload(image) : image;
            const result = await ocr.convert(input);
            setElapsed((performance.now() - t0) / 1000);
            setLatex(result);
            setPhase('result');
            if (result && !isRecognitionFailure(result)) {
                onConverted({ id: crypto.randomUUID(), latex: result, timestamp: Date.now(), image });
            }
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : String(err));
            setPhase('idle');
        }
    };

    const convert = () => {
        const image = upload ?? rasterizeStrokes(sketch.strokes);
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
        setTimeout(() => setCopied(false), COPIED_FEEDBACK_MS);
    };

    const downloading = mode === 'local' && ocr.progress > 0 && ocr.progress < 100;

    return (
        <section id="convert" className="card scroll-mt-24 overflow-hidden" aria-labelledby="convert-title">
            {/* header */}
            <div className="px-5 sm:px-6 pt-5 pb-4">
                <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                    <div>
                        <p className="eyebrow">Step 1</p>
                        <h2 id="convert-title" className="mt-1 text-[18px] font-semibold tracking-[-0.01em]">Draw or drop your math</h2>
                    </div>
                    <div className="flex items-center gap-3 text-[13px]">
                        <span className="text-muted">Run on</span>
                        <div className="seg-group" role="group" aria-label="Where to run">
                            <button aria-pressed={mode === 'local'} disabled={busy} onClick={() => setMode('local')}>This device</button>
                            <button aria-pressed={mode === 'cloud'} disabled={busy} onClick={() => setMode('cloud')}>Cloud</button>
                        </div>
                    </div>
                </div>
                <p className="mt-2 text-[13px] text-muted sm:text-right">{MODE_NOTE[mode]}</p>
            </div>

            {/* tools */}
            <div className="card-bar border-y px-5 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-x-5 gap-y-2 text-[13px]">
                <div className="flex items-center gap-5">
                    <div className="seg-group" role="group" aria-label="Tool">
                        <button aria-pressed={tool === 'pen'} onClick={() => setTool('pen')}>Pen</button>
                        <button aria-pressed={tool === 'eraser'} onClick={() => setTool('eraser')}>Eraser</button>
                        <button aria-pressed={tool === 'pan'} onClick={() => setTool('pan')} title="Drag to move around the board. Or hold Space.">Pan</button>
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
                    <button className="link" onClick={sketch.undo} disabled={!sketch.canUndo || !!upload}>Undo</button>
                    <button className="link" onClick={sketch.redo} disabled={!sketch.canRedo || !!upload}>Redo</button>
                    <button className="link" onClick={clear} disabled={!sketch.inked && !upload}>Clear</button>
                </div>
            </div>

            {/* board */}
            <div className="px-5 sm:px-6 pt-5 pb-5">
                <Canvas
                    strokes={sketch.strokes}
                    tool={tool}
                    strokeSize={strokeSize}
                    overlay={upload}
                    empty={!sketch.inked}
                    onStroke={(s) => { sketch.add(s); setError(null); }}
                    onDropFile={imageInput.readFile}
                />

                <div className="mt-4 flex items-center justify-between gap-4">
                    <label className="link text-[13px] text-muted cursor-pointer underline decoration-faint underline-offset-4">
                        <input ref={imageInput.fileInputRef} type="file" accept="image/*" className="sr-only" onChange={imageInput.onFileChange} />
                        {upload ? 'Choose a different image' : 'Upload an image instead'}
                    </label>
                    <button className="btn btn-lg" onClick={convert} disabled={!ready}>
                        {busy ? 'Converting…' : <>Convert to LaTeX <span aria-hidden="true">→</span></>}
                    </button>
                </div>
                {error && <p className="mt-2 text-right text-[13px] text-danger" role="alert">{error}</p>}
            </div>

            {/* result */}
            <div className="card-bar border-t px-5 sm:px-6 pt-4 pb-5 text-[13px]">
                <div className="flex items-baseline justify-between">
                    <span className="eyebrow">Step 2 · Result</span>
                    {phase === 'result' && elapsed !== null && <span className="text-faint tabular-nums">Converted in {elapsed.toFixed(1)} s</span>}
                </div>

                <div className={`mt-2.5 grid grid-cols-1 gap-4 ${phase === 'result' ? 'md:grid-cols-2' : ''}`}>
                    <div className="bg-white text-ink border border-edge rounded-lg min-h-[132px] p-4 flex flex-col items-center justify-center text-center overflow-auto" aria-live="polite">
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
                        <div className="flex flex-col fade-in">
                            <textarea
                                value={latex}
                                onChange={(e) => setLatex(e.target.value)}
                                spellCheck={false}
                                aria-label="LaTeX, editable"
                                className="flex-1 min-h-[88px] w-full p-3 bg-white rounded-lg border border-edge font-mono text-[12px] leading-relaxed text-ink resize-none focus:outline-none focus:border-ink/40"
                            />
                            <div className="mt-2 flex items-center justify-between gap-4">
                                <span className="min-w-0 text-faint">Edit the LaTeX and the preview follows.</span>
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
