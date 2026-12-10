import { useCallback, useState } from 'react';
import { initLocalAI, convertImageLocally } from '../services/localAI';
import { convertImageViaCloud } from '../services/cloudAI';
import type { ProcessingMode } from '../types';

// one interface over both recognisers, plus the local model's download progress
export function useOcrWorker(mode: ProcessingMode) {
    const [progress, setProgress] = useState(0);

    // local mode must await this before convert(); cloud has nothing to load
    const init = useCallback(
        (): Promise<void> => (mode === 'local' ? initLocalAI(setProgress) : Promise.resolve()),
        [mode],
    );

    const convert = useCallback(
        (image: string): Promise<string> => (mode === 'local' ? convertImageLocally(image) : convertImageViaCloud(image)),
        [mode],
    );

    return { init, convert, progress };
}
