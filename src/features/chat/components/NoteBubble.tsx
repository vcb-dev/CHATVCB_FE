import { AudioOutlined, StarFilled } from '@ant-design/icons';
import { fileSrc } from '@/api/client';
import { formatDuration } from '../utils/datetime';

type NoteContent = {
  text: string;
  gifUrl: string | null | undefined;
  voiceDurationMs?: number | null;
  closeFriendsOnly?: boolean;
};

/**
 * Thought bubble of a Messenger-style note: text (2 lines max) and/or a small GIF; placeholder when empty.
 * A close-friends note gets a green outline and star, like Instagram.
 */
export function NoteBubble(props: { note: NoteContent | null; placeholder?: string; large?: boolean }) {
  const { note, placeholder } = props;
  if (!note && !placeholder) {
    return null;
  }
  const closeFriends = Boolean(note?.closeFriendsOnly);
  const cls = ['note-bubble', props.large ? 'large' : '', note ? '' : 'placeholder', closeFriends ? 'close-friends' : '']
    .filter(Boolean)
    .join(' ');
  return (
    <span className={cls}>
      {closeFriends ? (
        <span className="note-bubble-star" role="img" aria-label="Bạn thân">
          <StarFilled />
        </span>
      ) : null}
      {note?.gifUrl ? <img className="note-bubble-gif" src={fileSrc(note.gifUrl)} alt="GIF" loading="lazy" /> : null}
      {note?.voiceDurationMs ? (
        <span className="note-bubble-voice" aria-label={`Ghi âm ${formatDuration(note.voiceDurationMs)}`}>
          <AudioOutlined /> {formatDuration(note.voiceDurationMs)}
        </span>
      ) : null}
      {note ? (note.text ? <span className="note-bubble-text">{note.text}</span> : null) : <span className="note-bubble-text">{placeholder}</span>}
    </span>
  );
}
