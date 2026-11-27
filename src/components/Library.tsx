import { useState } from 'react';
import type { HistoryItem } from '../types';
import { MODELS, PRIVACY } from '../content';

type Tab = 'history' | 'models' | 'privacy';
const TABS: Array<[Tab, string]> = [['history', 'History'], ['models', 'Models'], ['privacy', 'Privacy']];

interface Props {
    items: HistoryItem[];
    onDelete: (id: string) => void;
    onClearAll: () => void;
}

const time = (ts: number) => new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).toLowerCase();

// history, models and privacy tabs
export function Library({ items, onDelete, onClearAll }: Props) {
    const [tab, setTab] = useState<Tab>('history');
    const [copiedId, setCopiedId] = useState<string | null>(null);

    const copy = async (item: HistoryItem) => {
        await navigator.clipboard.writeText(item.latex);
        setCopiedId(item.id);
        setTimeout(() => setCopiedId((id) => (id === item.id ? null : id)), 1400);
    };

    return (
        <section id="library" className="scroll-mt-24" aria-label="Library">
            <div className="flex items-center gap-1.5 text-[15px]" role="tablist">
                {TABS.map(([t, label], i) => (
                    <span key={t} className="flex items-center gap-1.5">
                        {i > 0 && <span className="text-faint" aria-hidden="true">/</span>}
                        <button
                            role="tab"
                            aria-selected={tab === t}
                            onClick={() => setTab(t)}
                            className={tab === t ? 'text-ink' : 'text-muted hover:text-ink transition-colors'}
                        >
                            {label}
                        </button>
                    </span>
                ))}
            </div>

            <ul className="mt-4 text-[15px]" role="tabpanel">
                {tab === 'history' && (
                    items.length === 0 ? (
                        <li className="row text-muted">Nothing yet. Your conversions will show up here.</li>
                    ) : (
                        <>
                            {items.map((item) => (
                                <li key={item.id} className="row group">
                                    <button
                                        onClick={() => copy(item)}
                                        className="min-w-0 flex-1 text-left truncate font-mono text-[13px] text-muted group-hover:text-ink transition-colors"
                                        title="Copy LaTeX"
                                    >
                                        {item.latex}
                                    </button>
                                    <span className="shrink-0 flex items-center gap-4 text-[13px] text-faint">
                                        <span className="tabular-nums">{copiedId === item.id ? 'Copied ✓' : time(item.timestamp)}</span>
                                        <button onClick={() => onDelete(item.id)} className="hover:text-ink transition-colors" aria-label="Remove">×</button>
                                    </span>
                                </li>
                            ))}
                            <li className="row">
                                <button onClick={onClearAll} className="text-[13px] text-faint hover:text-ink transition-colors">Clear all</button>
                            </li>
                        </>
                    )
                )}

                {tab === 'models' && (
                    <>
                        <li className="row text-[13px] text-faint">
                            <span className="flex-1" />
                            <span className="w-[34%]">This device</span>
                            <span className="w-[34%]">Cloud</span>
                        </li>
                        {MODELS.map(([label, local, cloud]) => (
                            <li key={label} className="row">
                                <span className="flex-1 min-w-0 text-muted">{label}</span>
                                <span className="w-[34%] text-ink">{local}</span>
                                <span className="w-[34%] text-ink">{cloud}</span>
                            </li>
                        ))}
                    </>
                )}

                {tab === 'privacy' && PRIVACY.map(([title, body]) => (
                    <li key={title} className="py-3">
                        <span className="text-ink">{title}</span>
                        <p className="mt-0.5 text-muted leading-relaxed">{body}</p>
                    </li>
                ))}
            </ul>
        </section>
    );
}
