import { useQuery } from '@tanstack/react-query';
import { message } from 'antd';
import { useMemo, useRef, useState } from 'react';
import { api } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import { STRIP_GROUP_MATES_STALE_MS } from '@/lib/userNoteConstants';
import { UserAvatar } from '@/components/UserAvatar';
import type { LastSeenMap, PresenceUser, Room, User, UserNote } from '@/types';
import { lastSeenShort } from '../utils/presence';
import { isDirectRoom } from '../utils/rooms';
import { useCloseFriends } from '../hooks/useCloseFriends';
import { useHorizontalWheel } from '../hooks/useHorizontalWheel';
import { reactionSummary, stripEntries, type NoteViewTarget } from '../utils/userNotes';
import { NoteBubble } from './NoteBubble';

const MAX_ONLINE = 12;

function shortName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 2) {
    return parts.join(' ') || name;
  }
  return parts.slice(-2).join(' ');
}

export function OnlineStrip(props: {
  user: User;
  onlineUsers: PresenceUser[];
  rooms: Room[];
  notes: { mine: UserNote | null; byUser: Map<string, UserNote> };
  lastSeen: LastSeenMap;
  now: number;
  onOpenRoom: (room: Room) => void;
  onOpenNote: (target: NoteViewTarget) => void;
}) {
  const { user, onlineUsers, rooms, notes, onOpenRoom, onOpenNote } = props;
  const [openingId, setOpeningId] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  useHorizontalWheel(listRef);

  // presence.online không có ảnh đại diện: lấy ảnh từ phòng 1-1 nếu đã có, không thì từ ghi chú.
  const avatarOf = useMemo(() => {
    const map = new Map<string, string | undefined>();
    for (const r of rooms) {
      if (isDirectRoom(r) && r.peerUserId) {
        map.set(r.peerUserId, r.avatarUrl);
      }
    }
    return map;
  }, [rooms]);

  const groupMatesQuery = useQuery({
    queryKey: queryKeys.groupMates,
    queryFn: () => api.groupMates(),
    staleTime: STRIP_GROUP_MATES_STALE_MS,
  });
  const groupMates = useMemo(() => new Set(groupMatesQuery.data ?? []), [groupMatesQuery.data]);
  const { ids: closeFriends } = useCloseFriends();

  // Giờ tin cuối của phòng 1-1 với từng người (phòng 1-1 chỉ có trong danh sách khi đã có tin)
  const lastChatAt = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of rooms) {
      if (isDirectRoom(r) && r.peerUserId && r.lastMessageId) {
        map.set(r.peerUserId, Date.parse(r.updatedAt) || 0);
      }
    }
    return map;
  }, [rooms]);

  const items = useMemo(
    () =>
      stripEntries({
        meId: user.id,
        online: onlineUsers,
        notesByUser: notes.byUser,
        lastChatAt,
        groupMates,
        closeFriends,
        max: MAX_ONLINE,
      }),
    [user.id, onlineUsers, notes.byUser, lastChatAt, groupMates, closeFriends],
  );
  const mine = notes.mine;
  const mineSummary = reactionSummary(mine?.reactions ?? []);

  // Bấm avatar/tên luôn mở chat 1-1; muốn xem ghi chú thì bấm vào bong bóng (kiểu Messenger)
  async function openChat(targetId: string) {
    if (openingId) {
      return;
    }
    setOpeningId(targetId);
    try {
      const room = await api.createDirectRoom(targetId);
      onOpenRoom(room);
    } catch (err) {
      message.error(
        err instanceof Error ? err.message : 'Không mở được cuộc trò chuyện.',
      );
    } finally {
      setOpeningId((current) => (current === targetId ? null : current));
    }
  }

  return (
    <div className="online-strip">
      <div className="online-strip-title">Đang hoạt động</div>
      <div className="online-strip-list" ref={listRef}>
        <button
          type="button"
          className="online-strip-item mine"
          title={mine ? 'Ghi chú của bạn' : 'Tạo ghi chú'}
          aria-label={mine ? 'Xem ghi chú của bạn' : 'Tạo ghi chú'}
          onClick={() => onOpenNote(mine ? { kind: 'view', note: mine } : { kind: 'compose' })}
        >
          <span className="online-strip-note-slot">
            <NoteBubble note={mine} placeholder="Chia sẻ suy nghĩ…" />
          </span>
          <div className="online-strip-avatar-wrap">
            <UserAvatar
              size={48}
              className="avatar-initials"
              src={user.avatarUrl}
              name={user.name}
              zoomable={false}
            />
            {mineSummary.count > 0 ? (
              <span className="note-react-badge">
                {mineSummary.top} {mineSummary.count}
              </span>
            ) : null}
          </div>
          <span className="online-strip-name">Ghi chú của bạn</span>
        </button>
        {items.map((item) => {
          const note = notes.byUser.get(item.id);
          const offlineLabel = item.online ? '' : lastSeenShort(false, props.lastSeen[item.id], props.now);
          return (
            <div key={item.id} className="online-strip-item" title={item.name}>
              <span className="online-strip-note-slot">
                {note ? (
                  <button
                    type="button"
                    className="online-strip-note-btn"
                    aria-label={`Xem ghi chú của ${item.name}`}
                    onClick={() => onOpenNote({ kind: 'view', note })}
                  >
                    <NoteBubble note={note} />
                  </button>
                ) : null}
              </span>
              <button
                type="button"
                className="online-strip-person"
                aria-label={`Nhắn tin với ${item.name}`}
                disabled={openingId === item.id}
                onClick={() => void openChat(item.id)}
              >
                <div className="online-strip-avatar-wrap">
                  <UserAvatar
                    size={48}
                    className="avatar-initials"
                    src={avatarOf.get(item.id) || note?.avatarUrl}
                    name={item.name}
                    zoomable={false}
                    online={item.online}
                  />
                  {offlineLabel ? <span className="room-last-seen">{offlineLabel}</span> : null}
                </div>
                <span className="online-strip-name">{shortName(item.name)}</span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
