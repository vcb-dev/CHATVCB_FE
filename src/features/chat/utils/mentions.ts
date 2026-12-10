import type { PresenceUser, Room, RoomMember } from '@/types';

const OPEN_MENTION = /(?:^|[\s])@([A-Za-z0-9._-]*)$/;

export function handleFromEmail(email?: string) {
  return email?.split('@')[0] ?? '';
}

export function mentionOpen(draft: string) {
  return OPEN_MENTION.test(draft);
}

/** Gộp thành viên phòng (API) + đang online (socket) để ô @ luôn có người tag. */
export function buildMentionOptions(
  members: RoomMember[],
  online: PresenceUser[],
  userId: string,
  room: Room | null,
) {
  const map = new Map<string, { value: string; label: string }>();
  // 1-1 và Cloud không tag người, chỉ còn gọi agent
  const canTag = mentionsAllowed(room);
  for (const item of canTag ? members : []) {
    if (item.id === userId || !item.handle) {
      continue;
    }
    map.set(item.handle, {
      value: item.handle,
      label: `${item.displayName || item.name} (@${item.handle})`,
    });
  }
  for (const item of canTag ? online : []) {
    if (item.id === userId || !item.handle) {
      continue;
    }
    if (!map.has(item.handle)) {
      map.set(item.handle, {
        value: item.handle,
        label: `${item.name} (@${item.handle})`,
      });
    }
  }
  const agentName = room?.agentName?.trim();
  const everyone = canTag
    ? [{ value: ALL_HANDLE, label: '@all (Mọi người)' }]
    : [];
  const agents = [
    ...(agentName ? [{ value: agentName, label: `${agentName} (AI)` }] : []),
    { value: AGENT_HANDLE, label: '@agent (AI)' },
  ];
  return [...everyone, ...map.values(), ...agents];
}

// Cùng luật với BE (`extractMentions`): `@x` chỉ tính khi đứng đầu chuỗi hoặc sau ký tự
// không thuộc [A-Za-z0-9._-], nên địa chỉ email như `a@sale2.vn` không phải là tag.
const TAG = /(?:^|[^A-Za-z0-9._-])@([A-Za-z0-9._-]+)/g;

const HANDLE_CHAR = /[A-Za-z0-9._-]/;

/** `@` ở vị trí `at` có mở một tag không (cùng luật TAG): `Hoang@2026`, `a@sale2.vn` thì không. */
export function startsTag(text: string, at: number) {
  return at === 0 || !HANDLE_CHAR.test(text.charAt(at - 1));
}

/** Tách như `split` có nhóm bắt: chỉ số lẻ là `@handle` đúng luật TAG, chỉ số chẵn là chữ thường. */
export function splitMentions(text: string) {
  const parts: string[] = [];
  let from = 0;
  for (const match of text.matchAll(TAG)) {
    // match[0] có thể kèm ký tự đứng trước `@`; handle không chứa `@` nên lấy `@` cuối cùng
    const at = (match.index ?? 0) + match[0].lastIndexOf('@');
    parts.push(text.slice(from, at), `@${match[1]}`);
    from = at + 1 + match[1].length;
  }
  parts.push(text.slice(from));
  return parts;
}

/** handle (chữ thường) → tên hiện của tag: biệt danh trong nhóm, không có thì họ tên (BE gửi kèm tin: `mentionNames`). */
export type MentionNames = Record<string, string>;

/** `@sale2.` → `{ label: '@Hùng', rest: '.' }`: BE bỏ `._-` cuối khi so handle nên phần đuôi để ngoài tên. Không biết tên thì null. */
export function mentionLabel(tag: string, names?: MentionNames | null): { label: string; rest: string } | null {
  const raw = tag.slice(1);
  const handle = raw.replace(/[._-]+$/, '');
  const name = names?.[handle.toLowerCase()];
  return name ? { label: `@${name}`, rest: raw.slice(handle.length) } : null;
}

/** Đổi `@handle` trong chữ thường thành `@Tên` (xem trước, thông báo, trích dẫn, sao chép); handle lạ giữ nguyên. */
export function withMentionNames(text: string, names?: MentionNames | null): string {
  if (!names || !text.includes('@')) {
    return text;
  }
  return splitMentions(text)
    .map((part, index) => {
      const hit = index % 2 === 1 ? mentionLabel(part, names) : null;
      return hit ? hit.label + hit.rest : part;
    })
    .join('');
}

/** `mentionNames` cho tin vừa gõ (tin tạm hiện `@Tên` ngay, không chờ BE): chỉ các handle có trong `text`. */
export function mentionNamesOf(text: string, members: RoomMember[]): MentionNames {
  const names: MentionNames = {};
  if (!text.includes('@')) {
    return names;
  }
  const byHandle = new Map(members.map((member) => [member.handle.toLowerCase(), (member.displayName || member.name || '').trim()]));
  splitMentions(text).forEach((part, index) => {
    const handle = index % 2 === 1 ? part.slice(1).replace(/[._-]+$/, '').toLowerCase() : '';
    const name = handle ? byHandle.get(handle) : '';
    if (name) {
      names[handle] = name;
    }
  });
  return names;
}

/** Một người tag được trong ô soạn: tên chèn vào ô (`label`) và handle lưu thật trong tin. */
export type ComposerMention = { handle: string; label: string };

/**
 * Tên chèn vào ô soạn khi tag: biệt danh trong nhóm, không có thì họ tên. Hai người trùng tên thì thêm
 * handle (`Hùng (sale2)`), không thì lúc gửi không biết tag ai.
 */
export function composerMentions(members: RoomMember[]): ComposerMention[] {
  const base = members
    .filter((member) => member.handle)
    .map((member) => ({
      handle: member.handle.toLowerCase(),
      label: (member.displayName || member.name || '').trim() || member.handle,
    }));
  const count = new Map<string, number>();
  for (const item of base) {
    count.set(item.label, (count.get(item.label) ?? 0) + 1);
  }
  return base.map((item) => ((count.get(item.label) ?? 0) > 1 ? { ...item, label: `${item.label} (${item.handle})` } : item));
}

const NAME_CHAR = /[\p{L}\p{N}]/u;

/** Sau tên phải là hết chuỗi, khoảng trắng hay dấu câu; không phải chữ cái, cũng không phải `.x` (`@An` không ăn vào `@An.nguyen`). */
function endsName(text: string, at: number) {
  const next = text.charAt(at);
  if (!next) {
    return true;
  }
  if (NAME_CHAR.test(next)) {
    return false;
  }
  return !(/[._-]/.test(next) && HANDLE_CHAR.test(text.charAt(at + 1)));
}

/** `@Hùng Kế Toán họp nhé` → `@sale2 họp nhé` trước khi gửi / lưu sửa: BE, thông báo và app mobile chỉ hiểu `@handle`. */
export function namesToHandles(text: string, mentions: ComposerMention[]): string {
  if (!mentions.length || !text.includes('@')) {
    return text;
  }
  // Tên dài trước: có cả "Hùng" lẫn "Hùng Kế Toán" thì `@Hùng Kế Toán` phải khớp người sau
  const byLength = [...mentions].sort((a, b) => b.label.length - a.label.length);
  let out = '';
  let index = 0;
  while (index < text.length) {
    if (text[index] === '@' && startsTag(text, index)) {
      const hit = byLength.find(
        (item) => text.startsWith(item.label, index + 1) && endsName(text, index + 1 + item.label.length),
      );
      if (hit) {
        out += `@${hit.handle}`;
        index += 1 + hit.label.length;
        continue;
      }
    }
    out += text[index];
    index += 1;
  }
  return out;
}

/** Ngược lại khi mở sửa tin: `@sale2` → `@Hùng Kế Toán` trong ô soạn. */
export function handlesToNames(text: string, mentions: ComposerMention[]): string {
  return withMentionNames(text, Object.fromEntries(mentions.map((item) => [item.handle, item.label])));
}

const ALL_HANDLE = 'all';

export const AGENT_HANDLE = 'agent';

/** Tag người (kể cả `@all`) chỉ có ở nhóm thật; 1-1 và Cloud chỉ còn gọi `@agent`. */
export function mentionsAllowed(room: Pick<Room, 'kind' | 'isCloud'> | null | undefined) {
  return Boolean(room && room.kind === 'group' && !room.isCloud);
}

export function mentionsUser(content: string, handle: string, everyone = false) {
  const mine = handle.toLowerCase();
  for (const match of content.matchAll(TAG)) {
    const tagged = match[1].toLowerCase().replace(/[._-]+$/, '');
    if ((mine && tagged === mine) || (everyone && tagged === ALL_HANDLE)) {
      return true;
    }
  }
  return false;
}

export type MentionKind = 'all' | 'agent' | 'person';

export type MentionPerson = { name: string; avatarUrl?: string };

/** Dòng trong popup @ là `@all`, agent AI hay một người (để chọn avatar). */
export function mentionKind(handle: string, room: Pick<Room, 'agentName'> | null): MentionKind {
  if (handle === ALL_HANDLE) {
    return 'all';
  }
  if (handle === AGENT_HANDLE || handle === room?.agentName?.trim()) {
    return 'agent';
  }
  return 'person';
}

/** Tên + ảnh theo handle cho popup @: thành viên phòng trước, người online chỉ bổ sung (không có ảnh). */
export function mentionPeople(members: RoomMember[], online: PresenceUser[]) {
  const people = new Map<string, MentionPerson>();
  for (const item of members) {
    if (item.handle) {
      people.set(item.handle, { name: item.displayName || item.name, avatarUrl: item.avatarUrl });
    }
  }
  for (const item of online) {
    if (item.handle && !people.has(item.handle)) {
      people.set(item.handle, { name: item.name });
    }
  }
  return people;
}
