import { message as antMessage, notification } from 'antd';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Socket } from 'socket.io-client';
import { api } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import { closeSocket, connectSocket } from '@/api/socket';
import { applyNewsCommentCount, applyNewsReactions, refreshNewsCommentPreview } from '@/lib/newsCache';
import { isChatVisible, notifyIncoming } from '@/lib/notify';
import { onPushEndpointChange, pushEndpoint } from '@/lib/push';
import { TOPIC_GENERAL_KEY, topicKeyOf } from '@/lib/topicConstants';
import { USER_NOTES_EVENT } from '@/lib/userNoteConstants';
import { SPACE_EVENTS } from '@/lib/spacesConstants';
import type {
  SpaceAssignedEvent,
  SpaceIssue,
  SpaceIssueEvent,
  SpaceIssueRemovedEvent,
  SpaceRefEvent,
  SpaceRemovedEvent,
  SpaceSummary,
  SpaceTarget,
} from '@/features/spaces/types';
import { removeIssue, upsertIssue } from '@/features/spaces/utils/board';
import type {
  GalleryPendingEvent,
  GalleryReviewedEvent,
  NewsCommentsEvent,
  NewsPublishedEvent,
  NewsReactionsEvent,
  AgentPendingEvent,
  ChatMessage,
  LastSeenMap,
  PresenceLastSeenEvent,
  PresenceUser,
  Room,
  RoomMember,
  RoomRead,
  RoomReadEvent,
  RoomReadsEvent,
  RoomRemovedEvent,
  RoomClosedEvent,
  RoomRefreshEvent,
  RoomRequestsEvent,
  RoomTopicEvent,
  TaskEvent,
  TypingEvent,
  User,
  UserUpdatedEvent,
  CallAnsweredElsewhereEvent,
  CallEndedEvent,
  CallErrorEvent,
  CallIncomingEvent,
  CallPeer,
  CallPeerLeftEvent,
  CallPeerMediaEvent,
  CallSignalEvent,
  CallStartedEvent,
} from '@/types';
import type { CallSocketEvent } from '../utils/callEvents';
import { mentionsAllowed, mentionsUser, withMentionNames } from '../utils/mentions';
import { hasTemp, movedInTime, sortMessages } from '../utils/messageCache';
import {
  addIncoming,
  arrivedClientIds,
  getMessages,
  refreshAfterReconnect,
  settleSent,
} from '../utils/messageStore';
import { dropRoom } from '../utils/outbox';
import { isDirectRoom, isRoomMuted, previewOf, upsertRoom } from '../utils/rooms';
import { hasPendingReaction } from './useReactMessage';
import { isVoice } from '../utils/attachments';
import { richLabel } from '../utils/rich';
import { applyTopicEvent, recordTopicMessage, refreshTopicRoom } from './useTopics';

const TYPING_TTL_MS = 6000;

type Options = {
  user: User;
  myHandle: string;
  roomId: string;
  topicKey?: string;
  roomIdRef: RefObject<string>;
  rooms: Room[];
  refreshRooms: () => Promise<Room[]>;
  removeRoom: (roomId: string) => void;
  openRoom: (roomId: string, topicId?: string | null) => void;
  isViewingChat: () => boolean;
  isViewingNews: () => boolean;
  markMessageRead: (message?: ChatMessage, targetRoomId?: string) => void;
  setMessages: Dispatch<SetStateAction<ChatMessage[]>>;
  setPending: Dispatch<SetStateAction<boolean>>;
  setRooms: Dispatch<SetStateAction<Room[]>>;
  setOnline: Dispatch<SetStateAction<PresenceUser[]>>;
  /** Opens the Spaces workspace on a space/issue (assignment toast) */
  onOpenSpaceIssue: (target: SpaceTarget) => void;
};

export function useChatSocket(options: Options) {
  const [onlineUsers, setOnlineUsers] = useState<PresenceUser[]>([]);
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());
  const [typing, setTyping] = useState<TypingEvent[]>([]);
  const typingTimersRef = useRef(new Map<string, number>());
  const socketRef = useRef<Socket | null>(null);
  const joinedRoomRef = useRef('');
  const callHandlerRef = useRef<((event: CallSocketEvent) => void) | null>(null);
  const latestRef = useRef(options);
  latestRef.current = options;
  const queryClient = useQueryClient();

  useEffect(() => {
    const {
      roomIdRef,
      isViewingChat,
      setPending,
      setRooms,
      setOnline,
    } = latestRef.current;
    const socket = connectSocket();
    socketRef.current = socket;
    const typingTimers = typingTimersRef.current;

    function dropTyping(roomId: string, userId: string, topicId?: string | null) {
      const topicKey = topicKeyOf(topicId);
      const key = `${roomId}:${topicKey}:${userId}`;
      window.clearTimeout(typingTimers.get(key));
      typingTimers.delete(key);
      setTyping((current) =>
        current.filter((item) => item.roomId !== roomId || item.userId !== userId || topicKeyOf(item.topicId) !== topicKey),
      );
    }

    function alertIncoming(
      message: ChatMessage,
      room: Room,
      tagged: boolean,
      force = false,
    ) {
      if (!force && isRoomMuted(room) && !tagged) {
        return;
      }
      const name = room.title || room.name;
      if (tagged) {
        void antMessage.info({
          className: 'mention-alert',
          content:
            room.id === roomIdRef.current
              ? `${message.authorName} đã tag bạn`
              : `${message.authorName} đã tag bạn trong ${name}`,
        });
      }
      const isReminderDue = message.systemKind === 'reminder.due';
      notifyIncoming({
        title: isReminderDue ? 'Nhắc hẹn' : message.authorName,
        subtitle: name,
        body: isReminderDue
          ? message.content
          : (message.rich ? richLabel(message.rich) : '') ||
            withMentionNames(message.content.trim(), message.mentionNames) ||
            (isVoice(message) ? 'Tin nhắn thoại' : '') ||
            (message.fileName ? `[Tệp] ${message.fileName}` : '') ||
            (message.imageUrl ? 'Đã gửi một ảnh' : 'Tin nhắn mới'),
        mentioned: tagged,
        tag: message.id,
        roomId: room.id,
        topicId: message.topicId,
        onOpen: () => latestRef.current.openRoom(room.id, message.topicId),
      });
    }

    let connectedBefore = false;
    let roomsTimer = 0;
    socket.on('connect', () => {
      socket.emit('presence.get');
      socket.emit('inbox.subscribe');
      // Sự kiện việc lúc mất kết nối không được phát lại
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks });
      void queryClient.invalidateQueries({ queryKey: queryKeys.galleryLibrary });
      void queryClient.invalidateQueries({ queryKey: queryKeys.newsLibrary });
      // Lần nối đầu thì trang vừa tải xong; chỉ nối lại mới lỡ sự kiện phòng
      if (connectedBefore) {
        // Spaces events missed while offline (moves, deletes, removal from a space) are not replayed
        void queryClient.invalidateQueries({ queryKey: queryKeys.spaces });
        void queryClient.invalidateQueries({ queryKey: queryKeys.rooms });
        void queryClient.invalidateQueries({ queryKey: queryKeys.allTopics });
        refreshAfterReconnect(queryClient, roomIdRef.current);
      }
      if (roomIdRef.current) {
        socket.emit('join', roomIdRef.current);
        if (connectedBefore) {
          void queryClient.invalidateQueries({ queryKey: queryKeys.reads(roomIdRef.current) });
        }
      }
      connectedBefore = true;
    });
    // Danh sách phòng đổi mà không có sự kiện riêng (ghim, ẩn, nhãn, thu hồi tin, máy khác…)
    socket.on('rooms.changed', () => {
      // Gộp các lần báo liền nhau thành một lần tải
      window.clearTimeout(roomsTimer);
      roomsTimer = window.setTimeout(() => {
        void queryClient.invalidateQueries({ queryKey: queryKeys.rooms });
        // Chặn / bỏ chặn chỉ báo qua đây (tới cả hai phía): hồ sơ đã cache phải tải lại blockedByMe/blockedMe
        void queryClient.invalidateQueries({ queryKey: queryKeys.allUsers });
      }, 300);
    });
    // Đã đọc phòng này trên máy khác (hoặc chính máy này)
    socket.on('room.read', ({ roomId }: RoomReadEvent) => {
      if (latestRef.current.rooms.some((room) => room.id === roomId && room.isForum)) {
        void refreshTopicRoom(queryClient, roomId, setRooms);
        return;
      }
      setRooms((current) =>
        current.map((r) =>
          r.id === roomId ? { ...r, unreadCount: 0, mentioned: false, markedUnread: false } : r,
        ),
      );
    });
    socket.on('room.topic', (payload: RoomTopicEvent) => {
      applyTopicEvent(queryClient, payload);
      void queryClient.invalidateQueries({ queryKey: queryKeys.rooms });
    });
    socket.on('message', (message: ChatMessage) => {
      if (message.userId) {
        dropTyping(message.roomId, message.userId, message.topicId);
      }
      if (message.task) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.roomTasks(message.roomId) });
      }
      const { user, myHandle, rooms, refreshRooms } = latestRef.current;
      const known = rooms.find((r) => r.id === message.roomId);
      const topicKey = known?.isForum ? topicKeyOf(message.topicId) : undefined;
      const open = message.roomId === roomIdRef.current && latestRef.current.topicKey === topicKey;
      const mine = message.userId === user.id;
      // Tin của chính máy này vừa gửi: thay tin tạm (socket thường về trước POST)
      const clientId = message.clientId;
      const cached = getMessages(queryClient, message.roomId, topicKey);
      if (mine && clientId && (hasTemp(cached, clientId) || hasTemp(getMessages(queryClient, message.roomId), clientId))) {
        arrivedClientIds.add(clientId);
        void settleSent(queryClient, clientId, message);
      } else {
        // Mọi phòng có cache đều nhận tin mới (BE gửi tới mọi thành viên), mở lại phòng là thấy ngay
        addIncoming(queryClient, message, open, topicKey);
      }
      if (open) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.roomMedia(message.roomId) });
        if (message.role === 'agent') {
          setPending(false);
        }
      }
      const system = message.role === 'system';
      const reminder = message.systemKind === 'reminder.due';
      const shouldAlert = !mine && (!system || reminder);
      // Chỉ nhóm thật mới có tag; 1-1 và Cloud thì không
      const isTagged = (target: Room | undefined) =>
        !mine &&
        message.role === 'user' &&
        mentionsAllowed(target) &&
        mentionsUser(message.content, myHandle, true);
      const tagged = isTagged(known);
      const viewing = open && isViewingChat();
      const alreadyReceived = cached?.items.some((item) => item.id === message.id);
      const inc = !alreadyReceived && shouldAlert && !viewing ? 1 : 0;
      const topicPreview = known?.isForum
        ? recordTopicMessage(queryClient, message, user.id, inc, tagged && !viewing)
        : undefined;
      if (!mine && viewing) {
        latestRef.current.markMessageRead(message, message.roomId);
      }
      if (!known) {
        // refreshRooms gộp trang 1 vào cache và dùng lại lần tải đang chạy
        void refreshRooms()
          .then((list) => {
            const fresh = list.find((r) => r.id === message.roomId);
            if (fresh && shouldAlert) {
              alertIncoming(message, fresh, isTagged(fresh), reminder);
            }
          })
          .catch(() => {
            // Lỗi tải mà socket vẫn sống thì không có lần nối lại nào bù: thử lại sau ít giây
            window.clearTimeout(roomsTimer);
            roomsTimer = window.setTimeout(() => {
              void queryClient.invalidateQueries({ queryKey: queryKeys.rooms });
            }, 5000);
          });
        return;
      }
      if (shouldAlert) {
        alertIncoming(message, known, tagged, reminder);
      }
      setRooms((current) => {
        const target = current.find((r) => r.id === message.roomId);
        if (!target) {
          return current;
        }
        const isLatest = !target.isForum || Date.parse(message.createdAt) >= Date.parse(target.updatedAt);
        const updated: Room = {
          ...target,
          ...(isLatest ? {
            lastMessagePreview: target.isForum
              ? (topicPreview ?? target.lastMessagePreview)
              : previewOf(message, user.id, isDirectRoom(target)),
            updatedAt: message.createdAt,
            lastMessageId: message.id,
          } : {}),
          unreadCount: !target.isForum && viewing ? 0 : target.unreadCount + inc,
          mentioned: !target.isForum && viewing ? false : Boolean(target.mentioned) || tagged,
        };
        return upsertRoom(current, updated);
      });
      if (known.isForum && topicPreview === undefined) {
        void refreshTopicRoom(queryClient, message.roomId, setRooms, { message, viewerId: user.id });
      }
    });
    socket.on('gallery.pending', ({ pending, added }: GalleryPendingEvent) => {
      queryClient.setQueryData(queryKeys.galleryReviewCount, { pending });
      void queryClient.invalidateQueries({ queryKey: queryKeys.galleryReview });
      if (added) {
        // Cùng key nên gửi nhiều ảnh một lúc chỉ hiện một thông báo
        void antMessage.info({ key: 'gallery-pending', content: 'Có ảnh mới chờ duyệt' });
      }
    });

    socket.on('news.published', ({ title, source }: NewsPublishedEvent) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.newsPosts });
      // Bài đầu tiên của một nguồn làm hiện thêm tab
      void queryClient.invalidateQueries({ queryKey: queryKeys.newsSources });
      if (latestRef.current.isViewingNews()) {
        void api.markNewsSeen().catch(() => undefined);
        return;
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.newsUnread });
      void antMessage.info({
        key: 'news-published',
        content: source ? `${source} có bài viết mới: ${title}` : `Bản tin mới: ${title}`,
      });
    });

    socket.on('news.reactions', ({ postId, userId, kind, ...summary }: NewsReactionsEvent) => {
      applyNewsReactions(queryClient, postId, {
        ...summary,
        mine: userId === latestRef.current.user.id ? kind : undefined,
      });
      void queryClient.invalidateQueries({ queryKey: queryKeys.newsReactionUsers(postId) });
    });

    socket.on('news.comments', ({ postId, commentCount }: NewsCommentsEvent) => {
      applyNewsCommentCount(queryClient, postId, commentCount);
      void refreshNewsCommentPreview(queryClient, postId).catch(() => undefined);
      // Chỉ tải lại khi đang mở đúng bài đó, query không có ai dùng chỉ bị đánh dấu cũ
      void queryClient.invalidateQueries({ queryKey: queryKeys.newsComments(postId) });
    });

    socket.on('gallery.reviewed', ({ status, rejectReason }: GalleryReviewedEvent) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.galleryLibrary });
      void antMessage.open({
        key: 'gallery-reviewed',
        type: status === 'approved' ? 'success' : 'warning',
        content:
          status === 'approved'
            ? 'Ảnh của bạn đã được duyệt.'
            : `Ảnh của bạn bị từ chối: ${rejectReason ?? ''}`,
      });
    });

    socket.on('room.typing', (payload: TypingEvent) => {
      if (payload.userId === latestRef.current.user.id) {
        return;
      }
      if (!payload.typing) {
        dropTyping(payload.roomId, payload.userId, payload.topicId);
        return;
      }
      const topicKey = topicKeyOf(payload.topicId);
      const key = `${payload.roomId}:${topicKey}:${payload.userId}`;
      window.clearTimeout(typingTimers.get(key));
      setTyping((current) => {
        const same = (item: TypingEvent) =>
          item.roomId === payload.roomId && item.userId === payload.userId && topicKeyOf(item.topicId) === topicKey;
        return current.some(same)
          ? current.map((item) => (same(item) ? payload : item))
          : [...current, payload];
      });
      typingTimers.set(
        key,
        window.setTimeout(() => dropTyping(payload.roomId, payload.userId, payload.topicId), TYPING_TTL_MS),
      );
    });
    socket.on('agent.pending', (payload: AgentPendingEvent) => {
      if (payload.roomId === roomIdRef.current && !latestRef.current.topicKey) {
        setPending(true);
      }
    });
    socket.on('presence.online', (users: PresenceUser[]) => {
      setOnlineUsers(users);
      setOnlineUserIds(new Set(users.map((u) => u.id)));
    });
    const onLastSeen = (payload: PresenceLastSeenEvent) => {
      queryClient.setQueryData<LastSeenMap>(queryKeys.lastSeen, (m) => ({
        ...(m ?? {}),
        [payload.userId]: payload.lastSeenAt,
      }));
    };
    socket.on('presence.lastSeen', onLastSeen);
    socket.on('room.presence', (users: PresenceUser[]) => {
      setOnline(users);
      setOnlineUserIds((current) => {
        const next = new Set(current);
        for (const u of users) {
          next.add(u.id);
        }
        return next;
      });
    });
    socket.on('room.reads', (payload: RoomReadsEvent) => {
      const room = latestRef.current.rooms.find((item) => item.id === payload.roomId);
      if (!room?.isForum && payload.topicId) return;
      const key = queryKeys.reads(payload.roomId, room?.isForum ? topicKeyOf(payload.topicId) : undefined);
      queryClient.setQueryData<RoomRead[]>(key, payload.reads);
    });
    socket.on('message.updated', (message: ChatMessage) => {
      // Tin bị thu hồi không còn message.task nhưng việc đã rời danh sách của phòng
      if (message.task || message.recalled) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.roomTasks(message.roomId) });
      }
      // Còn lần thả cảm xúc của mình chờ server: giữ cảm xúc đang hiện, lấy phần còn lại
      const keepReactions = hasPendingReaction(message.id);
      queryClient.setQueriesData<NonNullable<ReturnType<typeof getMessages>>>(
        { queryKey: queryKeys.messages(message.roomId) }, (cache) => {
        if (!cache) return cache;
        const items = cache.items.map((item) => {
          if (item.id === message.id) {
            return keepReactions ? { ...message, reactions: item.reactions } : message;
          }
          if (item.replyTo?.id === message.id) {
            return {
              ...item,
              replyTo: {
                id: message.id,
                authorName: message.authorName,
                content: message.content,
                imageUrl: message.imageUrl,
                recalled: message.recalled,
                expired: message.expired,
                viewOnce: message.viewOnce,
              },
            };
          }
          return item;
        });
        // Thẻ bình chọn vừa được đưa xuống cuối (đổi giờ): sắp lại theo thời gian
        return { ...cache, items: movedInTime(cache.items, message) ? sortMessages(items) : items };
      });
      const forum = latestRef.current.rooms.some((item) => item.id === message.roomId && item.isForum);
      if (forum) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.topics(message.roomId) });
      }
      if (message.roomId === roomIdRef.current) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.roomMedia(message.roomId) });
        const key = queryKeys.pins(message.roomId, forum ? topicKeyOf(message.topicId) : undefined);
        queryClient.setQueryData<ChatMessage[]>(key, (current) => {
          if (!current) return current;
          if (message.pinned && !message.recalled) {
            return [message, ...current.filter((item) => item.id !== message.id)];
          }
          return current.filter((item) => item.id !== message.id);
        });
      }
    });
    socket.on('room.removed', (payload: RoomRemovedEvent) => {
      const { rooms, removeRoom } = latestRef.current;
      const gone = rooms.find((r) => r.id === payload.roomId);
      removeRoom(payload.roomId);
      // Không còn là thành viên: tin chờ gửi của phòng không gửi được nữa
      dropRoom(payload.roomId);
      if (gone) {
        void antMessage.info(`Bạn đã bị xóa khỏi nhóm ${gone.title || gone.name}.`);
      }
    });
    socket.on('room.closed', (payload: RoomClosedEvent) => {
      const { rooms, removeRoom } = latestRef.current;
      const gone = rooms.find((r) => r.id === payload.roomId);
      removeRoom(payload.roomId);
      dropRoom(payload.roomId);
      if (gone && payload.reason === 'dissolved') {
        void antMessage.info(`Nhóm ${gone.title || gone.name} đã bị giải tán.`);
      }
    });
    socket.on('room.updated', (next: Room) => {
      const old = latestRef.current.rooms.find((item) => item.id === next.id);
      setRooms((current) => current.map((item) => (item.id === next.id ? { ...item, ...next } : item)));
      if (typeof next.isForum === 'boolean' && Boolean(old?.isForum) !== next.isForum) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.messages(next.id), refetchType: 'none' });
        void queryClient.invalidateQueries({ queryKey: queryKeys.topics(next.id), refetchType: 'none' });
        void queryClient.invalidateQueries({ queryKey: queryKeys.pins(next.id), refetchType: 'none' });
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.rooms });
    });
    socket.on('room.requests', (payload: RoomRequestsEvent) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.joinRequests(payload.roomId) });
      if (payload.created) {
        const target = latestRef.current.rooms.find((r) => r.id === payload.roomId);
        const name = target?.title || target?.name || 'nhóm';
        void antMessage.info(`Có yêu cầu tham gia nhóm ${name}.`);
      }
    });
    socket.on('room.reminders', (payload: RoomRefreshEvent) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.reminders(payload.roomId) });
    });
    socket.on('room.reports', (payload: RoomRefreshEvent) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.reportTemplates(payload.roomId) });
      void queryClient.invalidateQueries({ queryKey: ['reportStats'] });
    });
    socket.on('room.notes', (payload: RoomRefreshEvent) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.notes(payload.roomId) });
    });
    socket.on(USER_NOTES_EVENT, () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.userNotes });
    });
    // Spaces boards: patch the cached board in place; spaces never opened on this device are skipped
    socket.on(SPACE_EVENTS.issue, ({ spaceId, issue }: SpaceIssueEvent) => {
      if (queryClient.getQueryData(queryKeys.spaceIssues(spaceId))) {
        queryClient.setQueryData<SpaceIssue[]>(queryKeys.spaceIssues(spaceId), (list) => upsertIssue(list, issue));
      }
    });
    socket.on(SPACE_EVENTS.issueRemoved, ({ spaceId, issueId }: SpaceIssueRemovedEvent) => {
      if (queryClient.getQueryData(queryKeys.spaceIssues(spaceId))) {
        queryClient.setQueryData<SpaceIssue[]>(queryKeys.spaceIssues(spaceId), (list) => removeIssue(list, issueId));
      }
    });
    socket.on(SPACE_EVENTS.updated, ({ spaceId }: SpaceRefEvent) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.spaces, exact: true });
      void queryClient.invalidateQueries({ queryKey: queryKeys.space(spaceId), exact: true });
    });
    socket.on(SPACE_EVENTS.removed, ({ spaceId, name, reason, actorId }: SpaceRemovedEvent) => {
      // Drop it from the list first so the page moves on before the board queries go away
      queryClient.setQueryData<SpaceSummary[]>(queryKeys.spaces, (list) => list?.filter((space) => space.id !== spaceId));
      queryClient.removeQueries({ queryKey: queryKeys.space(spaceId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.spaces, exact: true });
      if (actorId !== latestRef.current.user.id) {
        void antMessage.info({
          key: `space-removed-${spaceId}`,
          content: reason === 'deleted' ? `Không gian "${name}" đã bị xoá` : `Bạn không còn ở không gian "${name}"`,
        });
      }
    });
    socket.on(SPACE_EVENTS.assigned, ({ spaceId, issue, actorName }: SpaceAssignedEvent) => {
      const key = `space-issue-${issue.id}`;
      notification.info({
        key,
        title: `${actorName} giao cho bạn`,
        description: `${issue.key} · ${issue.title}`,
        className: 'space-assigned-toast',
        onClick: () => {
          notification.destroy(key);
          latestRef.current.onOpenSpaceIssue({ spaceId, issueId: issue.id });
        },
      });
    });
    // Tin nhắn đã báo rồi nên ở đây chỉ làm mới danh sách, không thông báo lần nữa
    socket.on('task', (payload: TaskEvent) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.taskLists });
      void queryClient.invalidateQueries({ queryKey: queryKeys.roomTasks(payload.task.roomId) });
    });
    // Tải lại thành viên phòng đang mở; tên người gửi trên các tin đã nạp đổi theo
    function refreshMembers() {
      const targetRoomId = roomIdRef.current;
      if (!targetRoomId) {
        return;
      }
      void queryClient
        .query({
          queryKey: queryKeys.members(targetRoomId),
          queryFn: () => api.members(targetRoomId),
          staleTime: 0,
        })
        .then((next) => {
          if (roomIdRef.current !== targetRoomId) {
            return;
          }
          const names = new Map(next.map((item) => [item.id, item.displayName || item.name]));
          latestRef.current.setMessages((current) =>
            current.map((item) => {
              if (!item.userId) {
                return item;
              }
              const name = names.get(item.userId);
              return name && name !== item.authorName ? { ...item, authorName: name } : item;
            }),
          );
        })
        .catch(() => {
          // làm mới nền; lỗi mạng thì giữ danh sách cũ
        });
    }
    socket.on('room.members', refreshMembers);
    socket.on('user.updated', (payload: UserUpdatedEvent) => {
      const rename = (list: PresenceUser[]) =>
        list.some((u) => u.id === payload.id && u.name !== payload.name)
          ? list.map((u) => (u.id === payload.id ? { ...u, name: payload.name } : u))
          : list;
      setOnlineUsers(rename);
      setOnline(rename);
      // Thành viên các phòng khác trong cache: lần mở sau tải lại thay vì hiện tên cũ
      void queryClient.invalidateQueries({ queryKey: queryKeys.allMembers, refetchType: 'none' });
      void queryClient.invalidateQueries({ queryKey: queryKeys.allContacts });
      void queryClient.invalidateQueries({ queryKey: queryKeys.user(payload.id) });
      const openId = roomIdRef.current;
      const openMembers = openId
        ? queryClient.getQueryData<RoomMember[]>(queryKeys.members(openId))
        : undefined;
      if (openMembers?.some((m) => m.id === payload.id)) {
        refreshMembers();
      }
    });
    socket.on('call.incoming', (data: CallIncomingEvent) => {
      callHandlerRef.current?.({ type: 'incoming', data });
    });
    socket.on('call.started', (data: CallStartedEvent) => {
      callHandlerRef.current?.({ type: 'started', data });
    });
    socket.on('call.peers', (data: CallPeer[]) => {
      callHandlerRef.current?.({ type: 'peers', data });
    });
    socket.on('call.peer-joined', (data: CallPeer) => {
      callHandlerRef.current?.({ type: 'peer-joined', data });
    });
    socket.on('call.peer-left', (data: CallPeerLeftEvent) => {
      callHandlerRef.current?.({ type: 'peer-left', data });
    });
    socket.on('call.peer-media', (data: CallPeerMediaEvent) => {
      callHandlerRef.current?.({ type: 'peer-media', data });
    });
    socket.on('call.signal', (data: CallSignalEvent) => {
      callHandlerRef.current?.({ type: 'signal', data });
    });
    socket.on('call.ended', (data: CallEndedEvent) => {
      callHandlerRef.current?.({ type: 'ended', data });
    });
    socket.on('call.answered-elsewhere', (data: CallAnsweredElsewhereEvent) => {
      callHandlerRef.current?.({ type: 'answered-elsewhere', data });
    });
    socket.on('call.error', (data: CallErrorEvent) => {
      callHandlerRef.current?.({ type: 'error', data });
    });
    // Báo BE cửa sổ này có đang được xem không (hiện + đang focus), kèm endpoint Web Push của máy:
    // push chỉ bỏ máy đang xem, các máy khác của cùng người (app Mac, điện thoại, trình duyệt khác) vẫn nhận
    let reportedActive: boolean | null = null;
    let reportedEndpoint: string | null = null;
    const reportActive = (force = false) => {
      const active = isChatVisible();
      const endpoint = pushEndpoint();
      if (socket.connected && (force || active !== reportedActive || endpoint !== reportedEndpoint)) {
        reportedActive = active;
        reportedEndpoint = endpoint;
        socket.emit('client.active', { active, endpoint });
      }
    };
    const reportActiveSoon = () => reportActive();
    socket.on('connect', () => reportActive(true));
    document.addEventListener('visibilitychange', reportActiveSoon);
    window.addEventListener('focus', reportActiveSoon);
    window.addEventListener('blur', reportActiveSoon);
    // App Mac: khoá màn hình / rảnh lâu mà cửa sổ vẫn focus (không có sự kiện blur)
    const offAway = window.chatvcb?.onAwayChange?.(reportActiveSoon);
    // Đăng ký push thường xong sau khi socket đã nối (lúc mở app): báo lại để BE biết socket này là máy nào
    const offPushEndpoint = onPushEndpointChange(reportActiveSoon);
    return () => {
      document.removeEventListener('visibilitychange', reportActiveSoon);
      window.removeEventListener('focus', reportActiveSoon);
      window.removeEventListener('blur', reportActiveSoon);
      offAway?.();
      offPushEndpoint();
      window.clearTimeout(roomsTimer);
      socket.off('presence.lastSeen', onLastSeen);
      closeSocket(socket);
      socketRef.current = null;
      for (const timer of typingTimers.values()) {
        window.clearTimeout(timer);
      }
      typingTimers.clear();
    };
  }, []);

  useEffect(() => {
    const socket = socketRef.current;
    if (!socket) {
      return;
    }
    if (joinedRoomRef.current && joinedRoomRef.current !== options.roomId) {
      socket.emit('leave', joinedRoomRef.current);
    }
    if (options.roomId) {
      socket.emit('join', options.roomId);
    }
    joinedRoomRef.current = options.roomId;
  }, [options.roomId]);

  const topicKey = options.topicKey;
  const emitTyping = useCallback((roomId: string, active: boolean) => {
    socketRef.current?.emit('typing', { roomId, typing: active, topicId: topicKey === TOPIC_GENERAL_KEY ? null : topicKey });
  }, [topicKey]);

  const emitCall = useCallback((event: string, payload?: unknown) => {
    socketRef.current?.emit(event, payload);
  }, []);

  const setCallHandler = useCallback((fn: ((event: CallSocketEvent) => void) | null) => {
    callHandlerRef.current = fn;
  }, []);

  return { onlineUsers, onlineUserIds, typing, emitTyping, emitCall, setCallHandler };
}
