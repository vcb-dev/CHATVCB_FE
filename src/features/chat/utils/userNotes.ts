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

/** People on the "Đang hoạt động" strip after my own tile: online first, then offline people with a note (newest first). */
export function stripEntries(args: {
  meId: string;
  online: PresenceUser[];
  notesByUser: Map<string, UserNote>;
  max: number;
}): StripEntry[] {
  const out: StripEntry[] = [];
  const seen = new Set<string>([args.meId]);
  for (const u of args.online) {
    if (out.length >= args.max) {
      return out;
    }
    if (!seen.has(u.id)) {
      seen.add(u.id);
      out.push({ id: u.id, name: u.name, online: true });
    }
  }
  const offline = [...args.notesByUser.values()]
    .filter((note) => !seen.has(note.userId))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  for (const note of offline) {
    if (out.length >= args.max) {
      break;
    }
    out.push({ id: note.userId, name: note.name, online: false });
  }
  return out;
}
