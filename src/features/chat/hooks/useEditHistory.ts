import { useCallback, useRef, useState } from 'react';

type History<T> = { past: T[]; present: T; future: T[] };

/**
 * Undo / redo for the image editor. `commit` adds one step; calls sharing the same `group`
 * (a slider drag, moving one text) merge into a single step until `endGroup` or another action.
 */
export function useEditHistory<T>(initial: T) {
  const [history, setHistory] = useState<History<T>>({ past: [], present: initial, future: [] });
  const groupRef = useRef<string | null>(null);

  const commit = useCallback((update: (current: T) => T, group?: string) => {
    // Decide outside the updater: React may run updaters later (and twice in StrictMode)
    const merge = group !== undefined && groupRef.current === group;
    groupRef.current = group ?? null;
    setHistory((current) => {
      const next = update(current.present);
      if (next === current.present) {
        return current;
      }
      return merge
        ? { ...current, present: next, future: [] }
        : { past: [...current.past, current.present], present: next, future: [] };
    });
  }, []);

  const endGroup = useCallback(() => {
    groupRef.current = null;
  }, []);

  const undo = useCallback(() => {
    groupRef.current = null;
    setHistory((current) =>
      current.past.length
        ? {
            past: current.past.slice(0, -1),
            present: current.past[current.past.length - 1],
            future: [current.present, ...current.future],
          }
        : current,
    );
  }, []);

  const redo = useCallback(() => {
    groupRef.current = null;
    setHistory((current) =>
      current.future.length
        ? { past: [...current.past, current.present], present: current.future[0], future: current.future.slice(1) }
        : current,
    );
  }, []);

  return {
    state: history.present,
    commit,
    endGroup,
    undo,
    redo,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
  };
}
