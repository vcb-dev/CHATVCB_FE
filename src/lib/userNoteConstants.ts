/** Max characters of a note's text (BE: NOTE_TEXT_MAX). */
export const NOTE_TEXT_MAX = 60;

/** Reactions a note accepts, in display order (BE: NOTE_REACTIONS). */
export const NOTE_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🔥'] as const;

/** Socket event: someone posted, removed or reacted to a note; refetch the list. */
export const USER_NOTES_EVENT = 'user-notes.changed';
