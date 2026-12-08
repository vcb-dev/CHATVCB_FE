import { AudioOutlined } from '@ant-design/icons';
import { fileSrc } from '@/api/client';
import { formatDuration } from '../utils/datetime';

type NoteContent = { text: string; gifUrl: string | null | undefined; voiceDurationMs?: number | null };

/** Thought bubble of a Messenger-style note: text (2 lines max) and/or a small GIF; placeholder when empty. */
export function NoteBubble(props: { note: NoteContent | null; placeholder?: string; large?: boolean }) {
  const { note, placeholder } = props;
  if (!note && !placeholder) {
    return null;
  }
  const cls = ['note-bubble', props.large ? 'large' : '', note ? '' : 'placeholder'].filter(Boolean).join(' ');
  return (
    <span className={cls}>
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
