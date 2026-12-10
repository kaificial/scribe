import { useMemo, useState } from 'react';
import { hasInk, visibleStrokes, type Action, type Stroke } from '../utils/sketch';

// stroke history with undo, redo and an undoable clear
export function useSketch() {
    const [actions, setActions] = useState<Action[]>([]);
    const [undone, setUndone] = useState<Action[]>([]);
    const strokes = useMemo(() => visibleStrokes(actions), [actions]);

    const push = (a: Action) => {
        setActions((prev) => [...prev, a]);
        setUndone([]);
    };

    return {
        strokes,
        inked: hasInk(strokes),
        canUndo: actions.length > 0,
        canRedo: undone.length > 0,
        add: (s: Stroke) => push(s),
        clear: () => { if (strokes.length) push('clear'); },
        undo: () => {
            if (!actions.length) return;
            setUndone((u) => [...u, actions[actions.length - 1]]);
            setActions(actions.slice(0, -1));
        },
        redo: () => {
            if (!undone.length) return;
            setActions((a) => [...a, undone[undone.length - 1]]);
            setUndone(undone.slice(0, -1));
        },
    };
}
