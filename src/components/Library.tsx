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
        <section id="library" className="card scroll-mt-24 overflow-hidden" aria-label="Library">
            <div className="px-5 sm:px-6 pt-4 flex items-end justify-between gap-4 border-b border-edge">
                <div className="flex items-center gap-5 text-[14px]" role="tablist">
                    {TABS.map(([t, label]) => (
                        <button
                            key={t}
                            role="tab"
                            aria-selected={tab === t}
                            onClick={() => setTab(t)}
                            className={`-mb-px pb-3 border-b-2 transition-colors duration-300 ${tab === t ? 'border-ink text-ink font-medium' : 'border-transparent text-muted hover:text-ink'}`}
                        >
                            {label}
                            {t === 'history' && items.length > 0 && <span className="ml-1.5 text-faint tabular-nums">{items.length}</span>}
                        </button>
                    ))}
                </div>
            </div>

            <ul key={tab} className="fade-in px-5 sm:px-6 py-2 text-[15px] divide-y divide-line" role="tabpanel">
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
                        <li className="grid grid-cols-[minmax(0,0.8fr)_minmax(0,1.1fr)_minmax(0,1.1fr)] gap-x-6 py-3 text-[13px] text-faint">
                            <span />
                            <span>This device</span>
                            <span>Cloud</span>
                        </li>
                        {MODELS.map(([label, local, cloud]) => (
                            <li key={label} className="grid grid-cols-[minmax(0,0.8fr)_minmax(0,1.1fr)_minmax(0,1.1fr)] gap-x-6 py-3.5 leading-snug">
                                <span className="text-muted">{label}</span>
                                <span className="text-ink">{local}</span>
                                <span className="text-ink">{cloud}</span>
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
