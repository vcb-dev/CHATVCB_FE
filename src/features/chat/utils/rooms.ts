import type { ChatMessage, Room, RoomHit } from '@/types';
import { isVoice } from './attachments';
import { recalledText } from './expiry';
import { withMentionNames } from './mentions';
import { richLabel } from './rich';

export function roomFromHit(hit: RoomHit): Room {
  return {
    ...hit,
    updatedAt: new Date().toISOString(),
    createdById: null,
  };
}

export function isDirectRoom(room: Room): boolean {
  return room.type === 'direct' || room.kind === 'direct';
}

export type RoomFilter =
  | { kind: 'all' }
  | { kind: 'unread' }
  | { kind: 'group' }
  | { kind: 'direct' }
  | { kind: 'label'; labelId: string };

function matchesFilter(room: Room, filter: RoomFilter): boolean {
  switch (filter.kind) {
    case 'unread':
      return room.unreadCount > 0 || (room.markedUnread ?? false);
    case 'group':
      return !isDirectRoom(room);
    case 'direct':
      return isDirectRoom(room);
    case 'label':
      return room.labelId === filter.labelId;
    default:
      return true;
  }
}

// Cloud của tôi luôn hiện ở đầu danh sách, không bộ lọc nào ẩn nó đi
export function filterRooms(rooms: Room[], filter: RoomFilter): Room[] {
  if (filter.kind === 'all') {
    return rooms;
  }
  return rooms.filter((r) => r.isCloud || matchesFilter(r, filter));
}

/** Số cuộc trò chuyện chưa đọc (cùng điều kiện với bộ lọc "Chưa đọc"), bỏ phòng đã ẩn. */
export function countUnreadRooms(rooms: Room[]): number {
  return rooms.filter((r) => !r.hidden && matchesFilter(r, { kind: 'unread' })).length;
}

// Số trên tab trình duyệt/Dock: phòng đã tắt thông báo chỉ tính khi có người tag mình (giống alertIncoming)
export function countAlertingRooms(rooms: Room[]): number {
  return rooms.filter(
    (r) =>
      !r.hidden &&
      matchesFilter(r, { kind: 'unread' }) &&
      (!isRoomMuted(r) || Boolean(r.mentioned)),
  ).length;
}

export const MUTE_OPTIONS: { minutes: number | null; label: string }[] = [
  { minutes: 60, label: '1 giờ' },
  { minutes: 240, label: '4 giờ' },
  { minutes: 480, label: '8 giờ' },
  { minutes: 1440, label: '24 giờ' },
  { minutes: null, label: 'Cho đến khi bật lại' },
];

export function isRoomMuted(room: Room, now: number = Date.now()): boolean {
  if (room.mutedUntil) {
    return new Date(room.mutedUntil).getTime() > now;
  }
  return Boolean(room.muted);
}

export function sortRooms(list: Room[]): Room[] {
  return [...list].sort((a, b) => {
    // Cloud của tôi luôn đứng đầu, trên cả phòng đã ghim
    const cloudA = Boolean(a.isCloud);
    const cloudB = Boolean(b.isCloud);
    if (cloudA !== cloudB) {
      return cloudA ? -1 : 1;
    }
    const pinA = Boolean(a.pinned);
    const pinB = Boolean(b.pinned);
    if (pinA !== pinB) {
      return pinA ? -1 : 1;
    }
    const timeA = new Date(a.updatedAt).getTime();
    const timeB = new Date(b.updatedAt).getTime();
    return timeB - timeA;
  });
}

export function upsertRoom(list: Room[], room: Room): Room[] {
  const index = list.findIndex((item) => item.id === room.id);
  let next: Room[];
  if (index >= 0) {
    next = [...list];
    next[index] = { ...next[index], ...room };
  } else {
    next = [room, ...list];
  }
  return sortRooms(next);
}

/** So hai bản của một phòng theo giá trị (lần poll nào cũng trả đối tượng mới dù nội dung không đổi). */
export function sameRoom(a: Room, b: Room): boolean {
  if (a === b) {
    return true;
  }
  const keys = Object.keys(a) as (keyof Room)[];
  if (keys.length !== Object.keys(b).length) {
    return false;
  }
  return keys.every((key) => {
    const x = a[key];
    const y = b[key];
    if (Object.is(x, y)) {
      return true;
    }
    return (
      typeof x === 'object' &&
      x !== null &&
      typeof y === 'object' &&
      y !== null &&
      JSON.stringify(x) === JSON.stringify(y)
    );
  });
}

export function mergeRooms(
  prev: Room[],
  next: Room[],
  currentId: string,
  hasMore = false,
  viewing = false,
): Room[] {
  let combinedNext = next;
  if (hasMore && next.length > 0) {
    const nextIds = new Set(next.map((r) => r.id));
    const lastTime = new Date(next[next.length - 1].updatedAt).getTime();
    const olderRooms = prev.filter(
      (r) => !nextIds.has(r.id) && new Date(r.updatedAt).getTime() < lastTime,
    );
    combinedNext = [...next, ...olderRooms];
  }
  const nextList = sortRooms(combinedNext).map((r) =>
    viewing && r.id === currentId && !r.isForum ? { ...r, unreadCount: 0 } : r,
  );
  const currentInPrev = prev.find((r) => r.id === currentId);
  if (
    currentInPrev &&
    isDirectRoom(currentInPrev) &&
    !currentInPrev.lastMessagePreview
  ) {
    const existsInNext = nextList.some((r) => r.id === currentId);
    if (!existsInNext) {
      return [currentInPrev, ...nextList];
    }
  }
  return nextList;
}

export function previewOf(
  message: ChatMessage,
  currentUserId?: string,
  isDirect = false,
): string {
  if (message.role === 'system') {
    return message.content;
  }
  let body = '';
  if (message.recalled) {
    body = recalledText(message);
  } else if (message.viewOnce) {
    body = 'Ảnh xem 1 lần';
  } else if (message.rich) {
    body = richLabel(message.rich);
  } else if (message.task) {
    body = `Việc: ${message.task.title}`;
  } else if (message.imageId || message.imageUrl) {
    body = 'Hình ảnh';
  } else if (message.fileId || message.fileUrl) {
    body = isVoice(message)
      ? 'Tin nhắn thoại'
      : message.fileName
        ? `[Tệp] ${message.fileName}`
        : 'Tệp đính kèm';
  } else {
    // Tag `@handle` hiện thành `@Tên` (biệt danh trong nhóm, không có thì họ tên), khớp dòng xem trước của BE
    const text = withMentionNames(message.content.trim(), message.mentionNames);
    body = text.length <= 120 ? text : `${text.slice(0, 120)}…`;
  }

  if (!body) {
    return '';
  }

  if (currentUserId && message.userId === currentUserId) {
    return `Bạn: ${body}`;
  }

  if (!isDirect && message.authorName) {
    return `${message.authorName}: ${body}`;
  }

  return body;
}

export function canEditItem(room: Room, creatorId: string, userId: string): boolean {
  return creatorId === userId || room.canManage === true;
}
