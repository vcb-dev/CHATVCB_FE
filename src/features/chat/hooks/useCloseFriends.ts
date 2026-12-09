import { useCallback, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { message } from 'antd';
import { api } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import { errorText } from '@/lib/errors';
import { CLOSE_FRIENDS_STALE_MS } from '@/lib/userNoteConstants';
import type { CloseFriend } from '@/types';

const EMPTY: CloseFriend[] = [];

const closeFriendsQuery = {
  queryKey: queryKeys.closeFriends,
  queryFn: () => api.closeFriends(),
  staleTime: CLOSE_FRIENDS_STALE_MS,
};

function byName(a: CloseFriend, b: CloseFriend): number {
  return a.name.localeCompare(b.name, 'vi');
}

/** My close friends (private one-way list): `friends` is null until loaded, `ids` is empty meanwhile. */
export function useCloseFriends(enabled = true) {
  const query = useQuery({ ...closeFriendsQuery, enabled });
  const ids = useMemo(() => new Set((query.data ?? EMPTY).map((u) => u.id)), [query.data]);
  return {
    friends: query.data ?? null,
    ids,
    isError: query.isError,
    refetch: query.refetch,
  };
}

/** Whether one person is on my list; a row re-renders only when this answer changes. */
export function useIsCloseFriend(userId: string | null | undefined): boolean {
  const { data } = useQuery({
    ...closeFriendsQuery,
    enabled: Boolean(userId),
    select: (list: CloseFriend[]) => list.some((u) => u.id === userId),
  });
  return data ?? false;
}

/** Add / remove close friends, then patch the cached list (refetch it if a request failed half way). */
export function useCloseFriendActions() {
  const queryClient = useQueryClient();

  const add = useCallback(
    async (people: CloseFriend[]): Promise<boolean> => {
      if (!people.length) {
        return true;
      }
      try {
        await Promise.all(people.map((p) => api.addCloseFriend(p.id)));
      } catch (err) {
        message.error(errorText(err, 'Không thêm được bạn thân'));
        void queryClient.invalidateQueries({ queryKey: queryKeys.closeFriends });
        return false;
      }
      if (queryClient.getQueryData(queryKeys.closeFriends)) {
        queryClient.setQueryData<CloseFriend[]>(queryKeys.closeFriends, (current = EMPTY) => {
          const known = new Set(current.map((u) => u.id));
          return [...current, ...people.filter((p) => !known.has(p.id))].sort(byName);
        });
      } else {
        // Never loaded: the people added alone are not the whole list
        void queryClient.invalidateQueries({ queryKey: queryKeys.closeFriends });
      }
      message.success(
        people.length === 1 ? `Đã thêm ${people[0].name} vào bạn thân` : `Đã thêm ${people.length} người vào bạn thân`,
      );
      return true;
    },
    [queryClient],
  );

  const remove = useCallback(
    async (person: CloseFriend): Promise<boolean> => {
      try {
        await api.removeCloseFriend(person.id);
      } catch (err) {
        message.error(errorText(err, 'Không bỏ được bạn thân'));
        return false;
      }
      queryClient.setQueryData<CloseFriend[]>(queryKeys.closeFriends, (current) =>
        current?.filter((u) => u.id !== person.id),
      );
      message.success(`Đã bỏ ${person.name} khỏi bạn thân`);
      return true;
    },
    [queryClient],
  );

  const toggle = useCallback(
    (person: CloseFriend, isCloseFriend: boolean) => (isCloseFriend ? remove(person) : add([person])),
    [add, remove],
  );

  return useMemo(() => ({ add, remove, toggle }), [add, remove, toggle]);
}
