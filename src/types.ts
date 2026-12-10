export interface HistoryItem {
    id: string;
    latex: string;
    timestamp: number;
    image?: string;
}

export type ProcessingMode = 'local' | 'cloud';
