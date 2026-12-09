import { useCallback, useState } from 'react';
import { COLLAPSED_COLUMNS_KEY } from '@/lib/spacesConstants';

function readCollapsed(): string[] {
  try {
    const raw = localStorage.getItem(COLLAPSED_COLUMNS_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

/** Column ids collapsed on this device; storage may be unavailable, the board still works. */
export function useCollapsedColumns() {
  const [collapsed, setCollapsed] = useState<string[]>(readCollapsed);
  const toggle = useCallback((columnId: string) => {
    setCollapsed((current) => {
      const next = current.includes(columnId)
        ? current.filter((id) => id !== columnId)
        : [...current, columnId];
      try {
        localStorage.setItem(COLLAPSED_COLUMNS_KEY, JSON.stringify(next));
      } catch {
        // per-device convenience only
      }
      return next;
    });
  }, []);
  return { collapsed, toggle };
}
