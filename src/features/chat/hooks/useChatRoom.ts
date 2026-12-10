import { message as antMessage } from 'antd';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import { CHAT_STICK_BOTTOM_PX } from '@/lib/chatScrollConstants';
import { threadKeyOf, topicKeyOf } from '@/lib/topicConstants';
import type {
  ChatMessage,
  PageMeta,
  PresenceUser,
  Room,
  RoomMember,
  RoomRead,
  User,
} from '@/types';
import { isTemp, prependOlder, receiveMessage, trimMessages, unreadAnchorId } from '../utils/messageCache';
import { getMessages, loadLatest, MESSAGES_GC_MS, updateMessages } from '../utils/messageStore';
import { isDirectRoom, previewOf, upsertRoom } from '../utils/rooms';
import { firstUnreadId } from '../utils/unread';
import { useRoomCacheSetter } from './useRoomCacheSetter';
import type { Workspace } from './useWorkspace';
import { refreshTopicRoom } from './useTopics';

const MAX_JUMP_PAGES = 10;
const EMPTY_READS: RoomRead[] = [];
const EMPTY_MEMBERS: RoomMember[] = [];
const EMPTY_PINS: ChatMessage[] = [];
const EMPTY_MESSAGES: ChatMessage[] = [];
const EMPTY_META: PageMeta = { hasMore: false, nextCursor: null };

/** Tin thật mới nhất (bỏ tin tạm chưa có id thật). */
function lastConfirmed(messages: ChatMessage[]): ChatMessage | undefined {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (!isTemp(messages[index])) {
      return messages[index];
    }
  }
  return undefined;
}

function flashMessage(el: HTMLElement) {
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.classList.add('flash');
  window.setTimeout(() => el.classList.remove('flash'), 2600);
}

export function useChatRoom({
  user,
  roomId,
  isForum,
  topicKey,
  topicUnread,
  findRoom,
  onTopicOpened,
  roomIdRef,
  unreadOnOpenRef,
  workspace,
  setRoomId,
  setRooms,
  isViewingChat,
  setError,
  onRoomOpened,
  paneOpen = true,
}: {
  user: User;
  roomId: string;
  isForum: boolean;
  topicKey?: string;
  topicUnread?: number;
  findRoom: (roomId: string) => Promise<Room>;
  onTopicOpened: (roomId: string, topicKey: string) => void;
  roomIdRef: RefObject<string>;
  unreadOnOpenRef: RefObject<{ roomId: string; count: number } | null>;
  workspace: Workspace;
  setRoomId: Dispatch<SetStateAction<string>>;
  setRooms: Dispatch<SetStateAction<Room[]>>;
  isViewingChat: () => boolean;
  setError: (error: string) => void;
  /** openMessage mở phòng chứa tin (kể cả phòng đang chọn) */
  onRoomOpened?: (roomId: string) => void;
  /** Khung tin đang hiện. Điện thoại: Back về danh sách thì false (khung chỉ bị ẩn, phòng vẫn chọn sẵn) */
  paneOpen?: boolean;
}) {
  const queryClient = useQueryClient();
  const threadKey = threadKeyOf(roomId, topicKey);
  const threadRef = useRef(threadKey);
  threadRef.current = threadKey;
  const enabled = Boolean(roomId) && (!isForum || Boolean(topicKey));
  // Tin theo phòng nằm trong cache: mở lại phòng đã xem thì hiện ngay, trang mới nhất tải lại ở nền
  // (staleTime 0) rồi trộn trong queryFn. Phòng chưa có cache thì không còn tin của phòng cũ trên màn hình.
  const messagesQuery = useQuery({
    queryKey: queryKeys.messages(roomId, topicKey),
    queryFn: () => loadLatest(queryClient, roomId, topicKey),
    enabled,
    staleTime: 0,
    gcTime: MESSAGES_GC_MS,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const cached = enabled ? messagesQuery.data : undefined;
  const messagesLoaded = Boolean(cached);
  const messages = cached?.items ?? EMPTY_MESSAGES;
  const pageMeta = cached?.meta ?? EMPTY_META;
  // Mọi chỗ sửa danh sách tin (socket, sửa, xóa, thả cảm xúc…) đều tác động lên phòng đang mở
  const setMessages: Dispatch<SetStateAction<ChatMessage[]>> = useCallback(
    (action) => {
      if (!enabled) {
        return;
      }
      updateMessages(queryClient, roomId, (cache) => {
        const items = typeof action === 'function' ? action(cache.items) : action;
        return items === cache.items ? cache : { ...cache, items };
      }, topicKey);
    },
    [queryClient, enabled, roomId, topicKey],
  );
  // Tin đầu tiên chưa đọc lúc mở phòng; tính một lần mỗi lần mở, ngay lần vẽ đầu có tin
  // (cùng lượt với tin để effect cuộn thấy vạch "Tin nhắn chưa đọc")
  const openSeqRef = useRef({ threadKey: '', seq: 0 });
  if (openSeqRef.current.threadKey !== threadKey) {
    openSeqRef.current = { threadKey, seq: openSeqRef.current.seq + 1 };
  }
  const openSeq = openSeqRef.current.seq;
  const unreadRef = useRef<{ seq: number; id: string | null; at: number }>({ seq: 0, id: null, at: 0 });
  if (messagesLoaded && unreadRef.current.seq !== openSeq) {
    const opened = unreadOnOpenRef.current;
    const id = firstUnreadId(
      messages.filter((item) => !isTemp(item)),
      topicKey ? (topicUnread ?? 0) : (opened?.roomId === roomId ? opened.count : 0),
      user.id,
    );
    const first = messages.find((item) => item.id === id);
    unreadRef.current = { seq: openSeq, id, at: first ? Date.parse(first.createdAt) : 0 };
  }
  const unreadFromId = unreadRef.current.seq === openSeq ? unreadAnchorId(messages, unreadRef.current) : null;
  const unreadScrolledRef = useRef('');
  const readsQuery = useQuery({
    queryKey: queryKeys.reads(roomId, topicKey),
    queryFn: () => api.reads(roomId, topicKey),
    enabled,
    // Đã nhận/đã xem tới qua socket `room.reads`, mà socket chỉ ở trong phòng đang mở:
    // mở lại phòng cũ thì tải mới vì lúc vắng mặt đã lỡ sự kiện
    staleTime: 0,
  });
  const membersQuery = useQuery({
    queryKey: queryKeys.members(roomId),
    queryFn: () => api.members(roomId),
    enabled: Boolean(roomId),
  });
  const pinsQuery = useQuery({
    queryKey: queryKeys.pins(roomId, topicKey),
    queryFn: () => api.pins(roomId, topicKey),
    enabled,
  });
  const reads = readsQuery.data ?? EMPTY_READS;
  const members = membersQuery.data ?? EMPTY_MEMBERS;
  const membersLoaded = membersQuery.status !== 'pending';
  const pins = pinsQuery.data ?? EMPTY_PINS;
  const setMembers = useRoomCacheSetter<RoomMember>(queryKeys.members, roomIdRef);
  const setPins: Dispatch<SetStateAction<ChatMessage[]>> = useCallback((action) => {
    if (!enabled) return;
    queryClient.setQueryData<ChatMessage[]>(queryKeys.pins(roomId, topicKey), (old) =>
      typeof action === 'function' ? action(old ?? []) : action,
    );
  }, [enabled, queryClient, roomId, topicKey]);
  const [online, setOnline] = useState<PresenceUser[]>([]);
  const [pending, setPending] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const loadingOlderRef = useRef(false);
  const listRef = useRef<HTMLDivElement>(null);
  // Khung tin đã cuộn lần trước; khác phần tử hiện tại nghĩa là khung vừa mount lại
  const scrolledListRef = useRef<HTMLDivElement | null>(null);
  // Lần cuộn trước khung có đang hiện không; false → true là vừa vào lại phòng từ danh sách (điện thoại)
  const paneShownRef = useRef(paneOpen);
  // Đang ở đáy: ảnh tải xong làm khung dài ra thì kéo tiếp xuống cuối; người dùng cuộn lên thì thôi
  const stickBottomRef = useRef(true);
  // Đang xem tin cũ (không ở đáy): hiện nút xuống tin mới nhất
  const [awayFromLatest, setAwayFromLatest] = useState(false);
  const lastMessageIdRef = useRef<string>('');
  const lastRoomIdRef = useRef<string>('');
  const pendingJumpRef = useRef<{ threadKey: string; id: string; createdAt?: string } | null>(null);
  const openRequestRef = useRef(0);
  // Tăng khi cần nhảy tới tin trong phòng đang mở, để effect nhảy chạy lại sau khi khung tin đã vẽ
  const [jumpTick, setJumpTick] = useState(0);
  const lastReadSentRef = useRef('');
  const messagesRef = useRef<ChatMessage[]>([]);
  const userRef = useRef(user);
  messagesRef.current = messages;
  userRef.current = user;
  loadingOlderRef.current = loadingOlder;

  const markMessageRead = useCallback(
    (message?: ChatMessage, targetRoomId?: string) => {
      const rid = targetRoomId || roomIdRef.current;
      if (!rid || !enabled || rid !== roomId || threadRef.current !== threadKey) {
        return;
      }
      // Tin tạm chưa có id thật thì BE không biết, lấy tin thật mới nhất
      const latest = message ?? lastConfirmed(messagesRef.current);
      if (!latest || isTemp(latest) || (topicKey && topicKeyOf(latest.topicId) !== topicKey)) {
        return;
      }
      const key = `${rid}:${latest.id}`;
      if (lastReadSentRef.current === key) {
        return;
      }
      lastReadSentRef.current = key;
      void api
        .markRead(rid, latest.id)
        .then((readsRes) => {
          queryClient.setQueryData(queryKeys.reads(rid, topicKey), readsRes);
          if (isForum) {
            void refreshTopicRoom(queryClient, rid, setRooms);
            return;
          }
          setRooms((current) =>
            current.map((r) => (r.id === rid ? { ...r, unreadCount: 0, mentioned: false } : r)),
          );
        })
        .catch(() => {
          if (lastReadSentRef.current === key) lastReadSentRef.current = '';
        });
    },
    [roomIdRef, setRooms, queryClient, enabled, roomId, topicKey, threadKey, isForum],
  );

  // Đổi phòng: rời phòng cũ thì cắt cache còn một trang (lần mở sau chỉ tải lại một trang)
  const prevRoomRef = useRef({ roomId, topicKey });
  useEffect(() => {
    const prev = prevRoomRef.current;
    prevRoomRef.current = { roomId, topicKey };
    if (prev.roomId && (prev.roomId !== roomId || prev.topicKey !== topicKey)) {
      updateMessages(queryClient, prev.roomId, (cache) => trimMessages(cache), prev.topicKey);
      if (pendingJumpRef.current?.threadKey !== threadKey) pendingJumpRef.current = null;
    }
    setPending(false);
    if (prev.roomId !== roomId) setOnline([]);
    setLoadingOlder(false);
  }, [roomId, topicKey]);

  // Lần mở đầu (chưa có cache) tải hỏng; có cache thì giữ cache, lỗi tải nền bỏ qua
  useEffect(() => {
    if (enabled && messagesQuery.isError && !messagesQuery.data) {
      setError('Không tải được tin nhắn.');
    }
  }, [enabled, messagesQuery.isError, messagesQuery.data, setError]);

  // Có tin (từ cache hay vừa tải) và mỗi khi tin thật mới nhất đổi: đang xem thì báo đã đọc
  const latestConfirmedId = lastConfirmed(messages)?.id ?? '';
  useEffect(() => {
    if (!roomId || !messagesLoaded) {
      return;
    }
    if (!latestConfirmedId) {
      if (isForum) return;
      setRooms((current) =>
        current.map((r) => (r.id === roomId ? { ...r, unreadCount: 0, mentioned: false } : r)),
      );
    } else if (isViewingChat()) {
      markMessageRead(undefined, roomId);
    }
  }, [threadKey, messagesLoaded, latestConfirmedId]);

  useEffect(() => {
    const el = listRef.current;
    if (!el) {
      return;
    }
    // Khung đang ẩn (display: none) thì cuộn không có tác dụng: để dành tới lúc hiện lại
    if (!paneOpen) {
      paneShownRef.current = false;
      return;
    }
    const latest = messages[messages.length - 1];
    const latestId = latest?.id ?? '';
    const roomChanged = lastRoomIdRef.current !== threadKey;
    const latestChanged = lastMessageIdRef.current !== latestId;
    // Sang Docs, Công việc… rồi quay lại Tin nhắn: khung tin mount mới với scrollTop = 0
    const remounted = scrolledListRef.current !== el;
    // Điện thoại: Back rồi vào lại đúng phòng đó (roomId không đổi, khung không mount lại). WebKit (PWA iPhone)
    // đưa khung từng bị ẩn về scrollTop 0 nên tải tin cũ liên tục; Chrome giữ chỗ cũ. Cả hai về tin mới nhất.
    const reopened = !paneShownRef.current;
    paneShownRef.current = true;

    // Đang kéo lên xem tin cũ mà có tin của người khác hoặc AI đang trả lời: giữ nguyên chỗ, nút xuống tin mới nhất hiện sẵn.
    // Tin mình gửi thì vẫn xuống cuối để thấy tin vừa gửi.
    const keepPlace =
      !roomChanged &&
      !remounted &&
      !reopened &&
      !stickBottomRef.current &&
      latest?.userId !== user.id;
    if (keepPlace && (latestChanged || pending)) {
      lastMessageIdRef.current = latestId;
      setAwayFromLatest(true);
    } else if (roomChanged || latestChanged || pending || remounted || reopened) {
      // Mở phòng có tin chưa đọc: đưa vạch lên đầu khung (một lần), sau đó tin mới vẫn cuộn xuống cuối
      const divider =
        unreadFromId && unreadScrolledRef.current !== threadKey
          ? el.querySelector<HTMLElement>('.unread-divider')
          : null;
      if (divider) {
        divider.scrollIntoView({ block: 'start' });
        unreadScrolledRef.current = threadKey;
        stickBottomRef.current = false;
      } else {
        el.scrollTop = el.scrollHeight;
        stickBottomRef.current = true;
      }
      setAwayFromLatest(el.scrollHeight - el.scrollTop - el.clientHeight >= CHAT_STICK_BOTTOM_PX);
      lastRoomIdRef.current = threadKey;
      lastMessageIdRef.current = latestId;
      scrolledListRef.current = el;
    }
  }, [messages, pending, threadKey, unreadFromId, workspace, paneOpen, user.id]);

  // Ảnh chưa tải thì chưa có chiều cao: cuộn xuống cuối xong, ảnh hiện ra lại đẩy đáy đi mất.
  // Gắn lại mỗi lần đổi màn vì quay về Tin nhắn là một khung tin mới.
  useEffect(() => {
    const el = listRef.current;
    if (!el) {
      return;
    }
    const onScroll = () => {
      stickBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < CHAT_STICK_BOTTOM_PX;
      setAwayFromLatest(!stickBottomRef.current);
    };
    // `load` của ảnh không nổi bọt, phải nghe ở pha capture
    const onLoad = () => {
      if (stickBottomRef.current) {
        el.scrollTop = el.scrollHeight;
      }
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    el.addEventListener('load', onLoad, true);
    return () => {
      el.removeEventListener('scroll', onScroll);
      el.removeEventListener('load', onLoad, true);
    };
  }, [workspace, enabled, threadKey]);

  // Nhảy tới tin chờ sẵn (mở từ Công việc, Docs…) chỉ khi tin của phòng đã vẽ và khung tin đã mount.
  // Gọi ngay hoặc trong requestAnimationFrame thì có lúc chạy trước khi React vẽ, báo nhầm "Không tìm thấy tin nhắn".
  // Đặt sau effect cuộn xuống cuối ở trên để vị trí tin không bị ghi đè.
  useEffect(() => {
    const target = pendingJumpRef.current;
    if (!target || target.threadKey !== threadKey || !messagesLoaded || !listRef.current) {
      return;
    }
    pendingJumpRef.current = null;
    void jumpToMessage(target.id, target.createdAt);
  }, [messagesLoaded, threadKey, jumpTick, workspace, paneOpen]);

  useEffect(() => {
    function markReadWhenViewing() {
      if (isViewingChat()) {
        markMessageRead();
      }
    }
    markReadWhenViewing();
    window.addEventListener('focus', markReadWhenViewing);
    document.addEventListener('visibilitychange', markReadWhenViewing);
    return () => {
      window.removeEventListener('focus', markReadWhenViewing);
      document.removeEventListener('visibilitychange', markReadWhenViewing);
    };
  }, [workspace, isViewingChat, markMessageRead]);

  // Nút xuống tin mới nhất: cuộn mượt về đáy, từ đó tin mới lại tự kéo xuống
  const scrollToLatest = useCallback(() => {
    const el = listRef.current;
    if (!el) {
      return;
    }
    stickBottomRef.current = true;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, []);

  async function loadOlder() {
    if (!roomId || loadingOlder || !pageMeta.hasMore || !pageMeta.nextCursor) {
      return;
    }
    const el = listRef.current;
    if (!el) {
      return;
    }
    const startRoom = roomId;
    setLoadingOlder(true);
    const prevScrollHeight = el.scrollHeight;
    try {
      const page = await api.messages(startRoom, pageMeta.nextCursor, topicKey);
      if (threadRef.current !== threadKey || roomIdRef.current !== startRoom) {
        return;
      }
      updateMessages(queryClient, startRoom, (cache) => prependOlder(cache, page.data, page.meta), topicKey);
      requestAnimationFrame(() => {
        if (el) {
          el.scrollTop += el.scrollHeight - prevScrollHeight;
        }
      });
    } catch {
      // ignore loading errors
    } finally {
      if (threadRef.current === threadKey) {
        setLoadingOlder(false);
      }
    }
  }

  async function jumpToMessage(id: string, createdAt?: string) {
    // Đang xem tin được nhảy tới: ảnh tải xong không kéo về đáy
    stickBottomRef.current = false;
    const el = document.getElementById(`msg-${id}`);
    if (el) {
      flashMessage(el);
      return;
    }
    if (loadingOlderRef.current) {
      antMessage.info('Đang tải tin cũ, thử lại sau giây lát.');
      return;
    }
    const startRoom = roomIdRef.current;
    let meta = getMessages(queryClient, startRoom, topicKey)?.meta ?? EMPTY_META;
    const older: ChatMessage[] = [];
    let found = false;
    let pages = 0;
    const hide = antMessage.loading('Đang tìm tin nhắn…', 0);
    setLoadingOlder(true);
    try {
      while (!found && meta.hasMore && meta.nextCursor && pages < MAX_JUMP_PAGES) {
        if (createdAt && new Date(meta.nextCursor) <= new Date(createdAt)) {
          break;
        }
        const page = await api.messages(startRoom, meta.nextCursor, topicKey);
        if (threadRef.current !== threadKey || roomIdRef.current !== startRoom) {
          return;
        }
        older.unshift(...page.data);
        meta = page.meta;
        pages += 1;
        found = page.data.some((m) => m.id === id);
      }
    } catch {
      antMessage.error('Không tải được tin nhắn cũ.');
      return;
    } finally {
      hide();
      if (threadRef.current === threadKey) {
        setLoadingOlder(false);
      }
    }
    if (pages > 0) {
      const reached = meta;
      updateMessages(queryClient, startRoom, (cache) => prependOlder(cache, older, reached), topicKey);
    }
    if (found) {
      requestAnimationFrame(() => {
        const target = document.getElementById(`msg-${id}`);
        if (target) {
          flashMessage(target);
        }
      });
    } else if (pages === MAX_JUMP_PAGES) {
      antMessage.info('Tin nhắn nằm quá xa, hãy cuộn lên để xem thêm.');
    } else {
      antMessage.info('Không tìm thấy tin nhắn (có thể đã bị xóa).');
    }
  }

  async function openMessage(targetRoomId: string, messageId: string, createdAt?: string, messageTopicId?: string | null) {
    const request = ++openRequestRef.current;
    const superseded = () => openRequestRef.current !== request || threadRef.current !== threadKey;
    try {
      const target = await findRoom(targetRoomId);
      if (superseded()) return;
      let nextTopicKey: string | undefined;
      if (target.isForum) {
        let nextTopicId = messageTopicId;
        if (nextTopicId === undefined) {
          const existing = queryClient.getQueriesData<NonNullable<ReturnType<typeof getMessages>>>({
            queryKey: queryKeys.messages(targetRoomId),
          }).flatMap(([, cache]) => cache?.items ?? []).find((item) => item.id === messageId);
          if (existing) nextTopicId = existing.topicId ?? null;
          let cursor: string | undefined;
          for (let index = 0; nextTopicId === undefined && index < MAX_JUMP_PAGES; index += 1) {
            const page = await api.messages(targetRoomId, cursor);
            if (superseded()) return;
            const found = page.data.find((item) => item.id === messageId);
            if (found) nextTopicId = found.topicId ?? null;
            const next = page.meta.nextCursor;
            if (!next || (createdAt && Date.parse(next) < Date.parse(createdAt))) break;
            cursor = next;
          }
          if (nextTopicId === undefined) {
            antMessage.info('Không tìm thấy tin nhắn trong các chủ đề của nhóm.');
            return;
          }
        }
        nextTopicKey = topicKeyOf(nextTopicId);
        onTopicOpened(targetRoomId, nextTopicKey);
      }
      pendingJumpRef.current = { threadKey: threadKeyOf(targetRoomId, nextTopicKey), id: messageId, createdAt };
      setRooms((current) => current.some((item) => item.id === target.id) ? current : upsertRoom(current, target));
      onRoomOpened?.(targetRoomId);
      setRoomId(targetRoomId);
      setJumpTick((tick) => tick + 1);
    } catch {
      if (!superseded()) antMessage.error('Không mở được tin nhắn.');
    }
  }

  function appendMessage(message: ChatMessage) {
    // Chèn vào cache đúng phòng của tin, không phải phòng đang mở
    const targetTopic = message.roomId === roomId && isForum ? topicKeyOf(message.topicId) : undefined;
    updateMessages(queryClient, message.roomId || roomIdRef.current, (cache) =>
      receiveMessage(cache, message), targetTopic);
    setRooms((current) => {
      const target = current.find((r) => r.id === (message.roomId || roomIdRef.current));
      if (!target || target.isForum) {
        return current;
      }
      const updated: Room = {
        ...target,
        lastMessagePreview: previewOf(message, userRef.current?.id, isDirectRoom(target)),
        updatedAt: message.createdAt,
      };
      return upsertRoom(current, updated);
    });
    markMessageRead(message, message.roomId || undefined);
  }

  function handleForwarded(sent: ChatMessage) {
    if (sent.roomId === roomIdRef.current) {
      appendMessage(sent);
      return;
    }
    setRooms((current) => {
      const target = current.find((r) => r.id === sent.roomId);
      if (!target || target.isForum) {
        return current;
      }
      return upsertRoom(current, {
        ...target,
        lastMessagePreview: previewOf(sent, userRef.current.id, isDirectRoom(target)),
        updatedAt: sent.createdAt,
      });
    });
  }

  return {
    messages,
    messagesLoaded,
    setMessages,
    unreadFromId,
    reads,
    members,
    setMembers,
    membersLoaded,
    pins,
    setPins,
    online,
    setOnline,
    pending,
    setPending,
    loadingOlder,
    listRef,
    awayFromLatest,
    scrollToLatest,
    loadOlder,
    markMessageRead,
    jumpToMessage,
    openMessage,
    appendMessage,
    handleForwarded,
  };
}
