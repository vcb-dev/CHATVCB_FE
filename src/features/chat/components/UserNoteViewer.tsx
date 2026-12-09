import { SendOutlined } from '@ant-design/icons';
import { Button, Input, Modal, message } from 'antd';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, ApiError, fileSrc } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import { UserAvatar } from '@/components/UserAvatar';
import { errorText } from '@/lib/errors';
import { isImeComposing } from '@/lib/keyboard';
import { NOTE_REACTIONS, NOTE_VOICE_LABEL } from '@/lib/userNoteConstants';
import type { RichPayload, Room, UserNote } from '@/types';
import { formatShort } from '../utils/datetime';
import { isDirectRoom } from '../utils/rooms';
import { addMyReaction, emojiTimes, groupReactionsByUser, reactionHint, reactionSummary } from '../utils/userNotes';
import { NoteBubble } from './NoteBubble';
import { VoiceBubble } from './VoiceBubble';

/** Trình phát của ghi chú ghi âm, dưới bong bóng. */
function NoteVoice({ note }: { note: UserNote }) {
  return note.voiceUrl ? (
    <div className="note-view-voice">
      <VoiceBubble url={fileSrc(note.voiceUrl)} durationMs={note.voiceDurationMs ?? 0} />
    </div>
  ) : null;
}

const HOUR_MS = 3_600_000;

/** Opens a Messenger-style note: someone else's (react + reply in 1-1 chat) or my own (who reacted, delete, post new). */
export function UserNoteViewer(props: {
  note: UserNote | null;
  onClose: () => void;
  onCompose: () => void;
  rooms: Room[];
  /** Opens the 1-1 room and sends the reply through the normal (optimistic) send path. */
  onReply: (room: Room, rich: RichPayload) => Promise<void>;
}) {
  const { note, onClose } = props;
  return (
    <Modal open={Boolean(note)} onCancel={onClose} footer={null} width={420} destroyOnHidden title={note?.mine ? 'Ghi chú của bạn' : 'Ghi chú'}>
      {note ? (
        note.mine ? (
          <MyNote note={note} onClose={onClose} onCompose={props.onCompose} />
        ) : (
          <OtherNote note={note} onClose={onClose} rooms={props.rooms} onReply={props.onReply} />
        )
      ) : null}
    </Modal>
  );
}

function OtherNote(props: {
  note: UserNote;
  onClose: () => void;
  rooms: Room[];
  onReply: (room: Room, rich: RichPayload) => Promise<void>;
}) {
  const { note, onClose } = props;
  const queryClient = useQueryClient();
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);

  // Each tap adds one (repeatable, never removed). Shown at once; on error refetch the truth instead of
  // rolling back, so other taps still in flight are not lost.
  async function react(emoji: string) {
    queryClient.setQueryData<UserNote[]>(queryKeys.userNotes, (list) =>
      list?.map((n) => (n.id === note.id ? { ...n, myReactions: addMyReaction(n.myReactions, emoji) } : n)),
    );
    try {
      await api.reactNote(note.id, emoji);
    } catch (err) {
      message.error(errorText(err, 'Không thả được cảm xúc'));
      void queryClient.invalidateQueries({ queryKey: queryKeys.userNotes });
      if (err instanceof ApiError && err.status === 404) {
        onClose();
      }
    }
  }

  async function send() {
    const text = reply.trim();
    if (!text || sending) {
      return;
    }
    setSending(true);
    try {
      // A 1-1 room already in the list needs no round trip; hidden or brand-new ones come from BE
      const room =
        props.rooms.find((r) => isDirectRoom(r) && r.peerUserId === note.userId) ??
        (await api.createDirectRoom(note.userId));
      onClose();
      await props.onReply(room, {
        type: 'noteReply',
        // BE cần noteText khi không có GIF: ghi chú chỉ có ghi âm thì trích dẫn là "🎤 Ghi âm"
        noteText: note.text || (note.voiceUrl ? NOTE_VOICE_LABEL : ''),
        ...(note.gifUrl ? { noteGifUrl: note.gifUrl } : {}),
        reply: text,
      });
    } catch (err) {
      message.error(errorText(err, 'Không gửi được trả lời'));
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="note-view">
      <NoteBubble note={note} large />
      <NoteVoice note={note} />
      <UserAvatar size={80} src={note.avatarUrl} name={note.name} zoomable={false} className="avatar-initials" />
      <strong className="note-view-name">{note.name}</strong>
      <small className="note-view-meta">
        Đăng {formatShort(note.createdAt)}
        {note.closeFriendsOnly ? ' · Bạn thân' : ''}
      </small>
      {/* Same tray as reacting to a chat message (long-press sheet): pill, round buttons, picked = filled circle */}
      <div className="note-react-row msg-sheet-reactions" role="group" aria-label="Thả cảm xúc">
        {NOTE_REACTIONS.map((emoji) => {
          const count = note.myReactions?.find((r) => r.emoji === emoji)?.count ?? 0;
          return (
            // key changes with the count so the pop animation replays on every tap
            <button
              key={`${emoji}-${count}`}
              type="button"
              className={`msg-sheet-emoji${count ? ' picked' : ''}`}
              aria-label={count ? `${emoji}, đã thả ${count} lần` : emoji}
              onClick={() => void react(emoji)}
            >
              {emoji}
              {count > 1 ? <span className="note-react-count">{count}</span> : null}
            </button>
          );
        })}
      </div>
      <small className="note-react-hint" aria-live="polite">
        {reactionHint(note.myReactions)}
      </small>
      <div className="note-reply">
        <Input
          value={reply}
          onChange={(e) => setReply(e.target.value)}
          placeholder={`Trả lời ${note.name}…`}
          maxLength={4000}
          onPressEnter={(e) => {
            if (!isImeComposing(e)) {
              void send();
            }
          }}
        />
        <Button
          type="primary"
          icon={<SendOutlined />}
          aria-label="Gửi trả lời"
          disabled={!reply.trim()}
          loading={sending}
          onClick={() => void send()}
        />
      </div>
    </div>
  );
}

function MyNote(props: { note: UserNote; onClose: () => void; onCompose: () => void }) {
  const { note, onClose } = props;
  const queryClient = useQueryClient();
  const [deleting, setDeleting] = useState(false);
  const groups = groupReactionsByUser(note.reactions ?? []);
  const total = reactionSummary(note.reactions ?? []).count;
  const hoursLeft = Math.max(1, Math.ceil((Date.parse(note.expiresAt) - Date.now()) / HOUR_MS));

  function remove() {
    Modal.confirm({
      title: 'Xóa ghi chú?',
      content: 'Mọi người sẽ không còn thấy ghi chú này.',
      okText: 'Xóa',
      cancelText: 'Hủy',
      okButtonProps: { danger: true },
      onOk: async () => {
        setDeleting(true);
        try {
          await api.deleteMyNote();
          await queryClient.invalidateQueries({ queryKey: queryKeys.userNotes });
          message.success('Đã xóa ghi chú');
          onClose();
        } catch (err) {
          message.error(errorText(err, 'Không xóa được ghi chú'));
        } finally {
          setDeleting(false);
        }
      },
    });
  }

  return (
    <div className="note-view">
      <NoteBubble note={note} large />
      <NoteVoice note={note} />
      <small className="note-view-meta">
        {note.closeFriendsOnly ? 'Chỉ bạn thân xem được · ' : ''}Còn {hoursLeft} giờ
      </small>
      <div className="note-view-section">
        <div className="note-view-section-title">Cảm xúc ({total})</div>
        {groups.length ? (
          <ul className="note-reaction-list">
            {groups.map((g) => (
              <li key={g.userId}>
                <UserAvatar size={28} src={g.avatarUrl} name={g.name} zoomable={false} className="avatar-initials" />
                <span className="note-reaction-name">{g.name}</span>
                <span className="note-reaction-emoji">{g.items.map(emojiTimes).join(' ')}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="note-view-empty">Chưa có ai bày tỏ cảm xúc</p>
        )}
      </div>
      <div className="note-view-actions">
        <Button danger loading={deleting} onClick={remove}>
          Xóa ghi chú
        </Button>
        <Button type="primary" onClick={props.onCompose}>
          Đăng ghi chú mới
        </Button>
      </div>
    </div>
  );
}
