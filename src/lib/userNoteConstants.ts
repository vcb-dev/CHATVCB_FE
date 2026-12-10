/** Max characters of a note's text (BE: NOTE_TEXT_MAX). */
export const NOTE_TEXT_MAX = 60;

/** Reactions a note accepts, in display order (BE: NOTE_REACTIONS). */
export const NOTE_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🔥'] as const;

/** A voice note is at most 30 seconds; the recorder stops itself (BE: NOTE_VOICE_MAX_MS). */
export const NOTE_VOICE_MAX_MS = 30_000;

/** Stands in for the note text when replying to a voice note without text (BE needs noteText). */
export const NOTE_VOICE_LABEL = '🎤 Ghi âm';

/** "Đang hoạt động" ranks group mates first; groups rarely change, so refetching that list every 5 minutes is enough. */
export const STRIP_GROUP_MATES_STALE_MS = 5 * 60 * 1000;

/** My close friends list only changes from my own actions (which update the cache), so it rarely needs a refetch. */
export const CLOSE_FRIENDS_STALE_MS = 5 * 60 * 1000;

/** Socket event: someone posted, removed or reacted to a note; refetch the list. */
export const USER_NOTES_EVENT = 'user-notes.changed';
