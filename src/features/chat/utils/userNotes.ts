import { NOTE_REACTIONS } from '@/lib/userNoteConstants';
import type { NoteReactionCount, PresenceUser, UserNote, UserNoteReaction } from '@/types';

export type StripEntry = { id: string; name: string; online: boolean };

/** What a click on a note opens: the composer for a new note, or the viewer of an existing one. */
export type NoteViewTarget = { kind: 'compose' } | { kind: 'view'; note: UserNote };

/** Notes still worth showing: not expired yet and not from someone in a block with me. */
export function visibleNotes(notes: UserNote[], now: number, hidden: ReadonlySet<string>): UserNote[] {
  return notes.filter((note) => Date.parse(note.expiresAt) > now && !hidden.has(note.userId));
}

/** Total taps (reactions repeat) and the most used emoji; ties go to the earlier one in NOTE_REACTIONS. */
export function reactionSummary(reactions: UserNoteReaction[]): { count: number; top: string | null } {
  const counts = new Map<string, number>();
  let total = 0;
  for (const r of reactions) {
    counts.set(r.emoji, (counts.get(r.emoji) ?? 0) + r.count);
    total += r.count;
  }
  let top: string | null = null;
  for (const emoji of NOTE_REACTIONS) {
    const n = counts.get(emoji) ?? 0;
    if (n > 0 && (top === null || n > (counts.get(top) ?? 0))) {
      top = emoji;
    }
  }
  return { count: total, top };
}

/** "×n" after an emoji tapped more than once. */
export function emojiTimes({ emoji, count }: NoteReactionCount): string {
  return count > 1 ? `${emoji}×${count}` : emoji;
}

/** Quiet line under the reaction tray confirming what I already sent. */
export function reactionHint(mine: NoteReactionCount[] | undefined): string {
  return mine?.length ? `Bạn đã thả ${mine.map(emojiTimes).join(' ')}` : 'Thả cảm xúc cho ghi chú này';
}

/** My counts after one more tap on `emoji` (optimistic update), in NOTE_REACTIONS order. */
export function addMyReaction(mine: NoteReactionCount[] | undefined, emoji: string): NoteReactionCount[] {
  const counts = new Map((mine ?? []).map((r) => [r.emoji, r.count]));
  counts.set(emoji, (counts.get(emoji) ?? 0) + 1);
  return NOTE_REACTIONS.flatMap((e) => (counts.has(e) ? [{ emoji: e, count: counts.get(e) as number }] : []));
}

export type ReactorGroup = { userId: string; name: string; avatarUrl: string; items: NoteReactionCount[] };

/** Owner's list: one row per person (server order = latest tap first), their emojis merged in NOTE_REACTIONS order. */
export function groupReactionsByUser(reactions: UserNoteReaction[]): ReactorGroup[] {
  const groups = new Map<string, ReactorGroup>();
  for (const r of reactions) {
    const group = groups.get(r.userId) ?? { userId: r.userId, name: r.name, avatarUrl: r.avatarUrl, items: [] };
    group.items.push({ emoji: r.emoji, count: r.count });
    groups.set(r.userId, group);
  }
  const order = (emoji: string) => (NOTE_REACTIONS as readonly string[]).indexOf(emoji);
  return [...groups.values()].map((g) => ({ ...g, items: g.items.sort((a, b) => order(a.emoji) - order(b.emoji)) }));
}

/**
 * People on the "Đang hoạt động" strip after my own tile: everyone online plus offline people with a note,
 * ranked close friend → online → most recent 1-1 chat → shares a group with me → has a note → the rest (by name),
 * then cut to `max`. A close friend still needs to be online or have a note to get a tile.
 */
export function stripEntries(args: {
  meId: string;
  online: PresenceUser[];
  notesByUser: Map<string, UserNote>;
  /** Time (ms) of the last message in my 1-1 room with each person */
  lastChatAt?: Map<string, number>;
  /** People who share at least one group with me */
  groupMates?: Set<string>;
  /** My close friends: always ahead of everyone else */
  closeFriends?: ReadonlySet<string>;
  max: number;
}): StripEntry[] {
  const people = new Map<string, StripEntry>();
  for (const u of args.online) {
    if (u.id !== args.meId && !people.has(u.id)) {
      people.set(u.id, { id: u.id, name: u.name, online: true });
    }
  }
  for (const note of args.notesByUser.values()) {
    if (note.userId !== args.meId && !people.has(note.userId)) {
      people.set(note.userId, { id: note.userId, name: note.name, online: false });
    }
  }
  const chatAt = (id: string) => args.lastChatAt?.get(id) ?? 0;
  const flag = (yes: boolean) => (yes ? 1 : 0);
  return [...people.values()]
    .sort(
      (a, b) =>
        flag(Boolean(args.closeFriends?.has(b.id))) - flag(Boolean(args.closeFriends?.has(a.id))) ||
        flag(b.online) - flag(a.online) ||
        chatAt(b.id) - chatAt(a.id) ||
        flag(Boolean(args.groupMates?.has(b.id))) - flag(Boolean(args.groupMates?.has(a.id))) ||
        flag(args.notesByUser.has(b.id)) - flag(args.notesByUser.has(a.id)) ||
        a.name.localeCompare(b.name, 'vi'),
    )
    .slice(0, args.max);
}
