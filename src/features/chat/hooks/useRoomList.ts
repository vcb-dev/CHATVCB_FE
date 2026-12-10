import { message as antMessage } from 'antd';
import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import type { PageMeta, Room, RoomsPage } from '@/types';
import { mergeRooms, sortRooms, upsertRoom } from '../utils/rooms';

const EMPTY_ROOMS: Room[] = [];
const EMPTY_META: PageMeta = { hasMore: false, nextCursor: null };

export function useRoomList({
  isViewingChat,
  setError,
  onRoomOpened,
}: {
  isViewingChat: () => boolean;
  setError: (error: string) => void;
  /** Người dùng chủ động mở phòng (openRoom/selectRoom); phòng tự chọn khi tải danh sách hay sau khi xoá phòng thì không gọi. */
  onRoomOpened?: (roomId: string) => void;
}) {
  const [roomId, setRoomId] = useState('');
  const [loadingOlderRooms, setLoadingOlderRooms] = useState(false);
  const hasLoadedMoreRoomsRef = useRef(false);
  const roomIdRef = useRef('');
  // Số chưa đọc của phòng ngay lúc mở (selectRoom đặt về 0 ngay), để dựng vạch "Tin nhắn chưa đọc".
  const unreadOnOpenRef = useRef<{ roomId: string; count: number } | null>(null);

  useEffect(() => {
    roomIdRef.current = roomId;
  }, [roomId]);

  const queryClient = useQueryClient();

  const fetchRoomList = useCallback(async (): Promise<RoomsPage> => {
    const page = await api.rooms();
    const prev = queryClient.getQueryData<RoomsPage>(queryKeys.rooms);
    const merged = mergeRooms(prev?.data ?? [], page.data, roomIdRef.current, page.meta.hasMore, isViewingChat());
    if (!prev || !roomIdRef.current) {
      if (!roomIdRef.current && merged[0]) {
        unreadOnOpenRef.current = { roomId: merged[0].id, count: merged[0].unreadCount };
      }
      setRoomId((current) => current || merged[0]?.id || '');
    } else if (!merged.some((r) => r.id === roomIdRef.current)) {
      setRoomId(merged[0]?.id ?? '');
    }
    const keepMeta = Boolean(prev) && hasLoadedMoreRoomsRef.current && page.meta.hasMore;
    if (!page.meta.hasMore) {
      hasLoadedMoreRoomsRef.current = false;
    }
    return { data: merged, meta: keepMeta && prev ? prev.meta : page.meta };
  }, [queryClient, isViewingChat]);

  // Không poll: thay đổi tới qua socket (message, room.updated, rooms.changed, room.read…),
  // nối lại socket thì tải lại; quay lại tab cũng tải lại cho chắc
  const { data, isError, isPending } = useQuery({
    queryKey: queryKeys.rooms,
    queryFn: fetchRoomList,
    refetchOnWindowFocus: true,
  });
  const rooms = data?.data ?? EMPTY_ROOMS;
  const roomsMeta = data?.meta ?? EMPTY_META;

  const room = useMemo(
    () => rooms.find((item) => item.id === roomId) ?? null,
    [rooms, roomId],
  );

  useEffect(() => {
    if (isError && !data) {
      setError('Không tải được danh sách phòng.');
    }
  }, [isError, data, setError]);

  const setRooms: Dispatch<SetStateAction<Room[]>> = useCallback(
    (action) => {
      queryClient.setQueryData<RoomsPage>(queryKeys.rooms, (old) =>
        old && { data: typeof action === 'function' ? action(old.data) : action, meta: old.meta },
      );
    },
    [queryClient],
  );

  // Danh sách nạp theo trang và bỏ phòng đã ẩn, nên phòng cần mở có thể chưa có ở FE
  function findRoom(id: string): Promise<Room> {
    const known = rooms.find((item) => item.id === id);
    return known ? Promise.resolve(known) : api.room(id);
  }

  async function openRoom(nextRoom: Room) {
    if (nextRoom.kind === 'group' && nextRoom.isForum === undefined) {
      try {
        nextRoom = await api.room(nextRoom.id);
      } catch (err) {
        antMessage.error(err instanceof Error ? err.message : 'Không mở được phòng.');
        return;
      }
    }
    if (nextRoom.hidden) {
      try {
        await api.updateRoomPrefs(nextRoom.id, { hidden: false });
      } catch (err) {
        antMessage.error(err instanceof Error ? err.message : 'Không mở được phòng.');
        return;
      }
    }
    unreadOnOpenRef.current = { roomId: nextRoom.id, count: nextRoom.unreadCount ?? 0 };
    setRooms((prev) => upsertRoom(prev, {
      ...nextRoom,
      hidden: false,
      ...(nextRoom.isForum ? { markedUnread: false } : {}),
    }));
    setRoomId(nextRoom.id);
    onRoomOpened?.(nextRoom.id);
  }

  // Giữ nguyên danh tính giữa các lần vẽ để dòng phòng (RoomListItem) không phải vẽ lại
  const selectRoom = useCallback(
    (next: Room) => {
      unreadOnOpenRef.current = { roomId: next.id, count: next.unreadCount };
      setRoomId(next.id);
      onRoomOpened?.(next.id);
      // Xóa luôn dấu @ và "đánh dấu chưa đọc", không chờ markRead trả về
      setRooms((current) =>
        current.map((r) => {
          if (r.id !== next.id) return r;
          return r.isForum
            ? { ...r, markedUnread: false }
            : { ...r, unreadCount: 0, mentioned: false, markedUnread: false };
        }),
      );
    },
    [setRooms, onRoomOpened],
  );

  function updateRoom(next: Room) {
    setRooms((current) => current.map((item) => (item.id === next.id ? { ...item, ...next } : item)));
  }

  const removeRoom = useCallback(
    (removedRoomId: string) => {
      setRooms((prev) => {
        const next = prev.filter((item) => item.id !== removedRoomId);
        if (roomIdRef.current === removedRoomId) {
          setRoomId(next[0]?.id ?? '');
        }
        return next;
      });
    },
    [setRooms],
  );

  async function loadMoreRooms() {
    const meta = queryClient.getQueryData<RoomsPage>(queryKeys.rooms)?.meta;
    if (loadingOlderRooms || !meta?.hasMore || !meta.nextCursor) {
      return;
    }
    setLoadingOlderRooms(true);
    hasLoadedMoreRoomsRef.current = true;
    try {
      const page = await api.rooms(meta.nextCursor);
      queryClient.setQueryData<RoomsPage>(queryKeys.rooms, (old) => {
        if (!old) {
          return old;
        }
        const existingIds = new Set(old.data.map((r) => r.id));
        const newRooms = page.data.filter((r) => !existingIds.has(r.id));
        return {
          data: sortRooms([...old.data, ...newRooms]),
          meta: page.meta,
        };
      });
    } catch (err) {
      antMessage.error(
        err instanceof Error ? err.message : 'Không tải thêm được danh sách phòng.',
      );
    } finally {
      setLoadingOlderRooms(false);
    }
  }

  const refreshRooms = useCallback(
    // staleTime 0: gọi khi có tin của phòng chưa có trong danh sách, cache dù mới tải cũng chưa có phòng đó
    () =>
      queryClient
        .query({ queryKey: queryKeys.rooms, queryFn: fetchRoomList, staleTime: 0 })
        .then((page) => page.data),
    [queryClient, fetchRoomList],
  );

  return {
    rooms,
    setRooms,
    room,
    roomId,
    setRoomId,
    roomIdRef,
    roomsMeta,
    loadingOlderRooms,
    loadingRooms: isPending,
    findRoom,
    openRoom,
    selectRoom,
    unreadOnOpenRef,
    updateRoom,
    removeRoom,
    loadMoreRooms,
    refreshRooms,
  };
}
