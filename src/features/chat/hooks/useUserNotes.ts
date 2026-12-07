import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import type { UserNote } from '@/types';
import { visibleNotes } from '../utils/userNotes';

const EMPTY: UserNote[] = [];

/**
 * Company-wide Messenger-style notes. The server already drops blocked pairs and expired notes;
 * filtering again here hides them at once when a block happens or a note expires while the app is open.
 */
export function useUserNotes(hidden: ReadonlySet<string>, now: number) {
  const { data = EMPTY, isPending } = useQuery({
    queryKey: queryKeys.userNotes,
    queryFn: api.userNotes,
  });
  return useMemo(() => {
    const notes = visibleNotes(data, now, hidden);
    const byUser = new Map<string, UserNote>();
    let mine: UserNote | null = null;
    for (const note of notes) {
      if (note.mine) {
        mine = note;
      } else {
        byUser.set(note.userId, note);
      }
    }
    return { notes, mine, byUser, isPending };
  }, [data, now, hidden, isPending]);
}
