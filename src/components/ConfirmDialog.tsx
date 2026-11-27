import { useEffect, useRef } from 'react';
import type { ProcessingMode } from '../types';

const COPY: Record<ProcessingMode, { title: string; body: string; confirm: string }> = {
    cloud: {
        title: 'Send to cloud',
        body: 'The cropped image goes over HTTPS to Claude, which sends back the LaTeX.',
        confirm: 'Send',
    },
    local: {
        title: 'Run on this device',
        body: 'The first local run downloads the model (a few hundred MB). After that it works offline, on your device.',
        confirm: 'Download and run',
    },
};

interface Props {
    open: boolean;
    mode: ProcessingMode;
    onConfirm: () => void;
    onCancel: () => void;
}

export function ConfirmDialog({ open, mode, onConfirm, onCancel }: Props) {
    const ref = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        const dialog = ref.current;
        if (!dialog) return;
        if (open && !dialog.open) dialog.showModal();
        if (!open && dialog.open) dialog.close();
    }, [open]);

    const { title, body, confirm } = COPY[mode];

    return (
        <dialog
            ref={ref}
            aria-labelledby="confirm-title"
            onCancel={(e) => { e.preventDefault(); onCancel(); }}
            onClick={(e) => e.target === e.currentTarget && onCancel()}
            className="w-[min(360px,calc(100vw-32px))] p-0 bg-paper text-ink border border-line backdrop:bg-ink/20"
        >
            <div className="p-6">
                <h2 id="confirm-title" className="text-[17px] font-semibold tracking-[-0.01em]">{title}</h2>
                <p className="mt-3 text-[14px] leading-relaxed text-muted">{body}</p>
                <p className="mt-2 text-[13px] text-faint">We’ll only ask once.</p>
                <div className="mt-6 flex items-center justify-end gap-4 text-[13px]">
                    <button className="link text-muted" onClick={onCancel}>Cancel</button>
                    <button className="btn" onClick={onConfirm} autoFocus>{confirm}</button>
                </div>
            </div>
        </dialog>
    );
}
