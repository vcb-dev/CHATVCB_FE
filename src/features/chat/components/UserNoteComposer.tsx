import { AudioOutlined, CloseOutlined, GifOutlined, SmileOutlined } from '@ant-design/icons';
import { Button, Input, Modal, message } from 'antd';
import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, fileSrc } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import { UserAvatar } from '@/components/UserAvatar';
import { errorText } from '@/lib/errors';
import { isImeComposing } from '@/lib/keyboard';
import { NOTE_TEXT_MAX, NOTE_VOICE_MAX_MS } from '@/lib/userNoteConstants';
import type { User } from '@/types';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import { StickerPanel } from './StickerButton';
import { VoiceBubble } from './VoiceBubble';
import { VoiceRecorderBar } from './VoiceRecorderBar';

type RecordedVoice = { blob: Blob; url: string; durationMs: number };

/**
 * "Ghi chú mới" like Messenger: short text + emoji + GIF, or a voice clip (≤ 30 s) with optional text,
 * visible company-wide for 24 hours. Posting replaces the current note.
 */
export function UserNoteComposer(props: { open: boolean; user: User; onClose: () => void }) {
  const { open, user, onClose } = props;
  const queryClient = useQueryClient();
  const [text, setText] = useState('');
  const [gifUrl, setGifUrl] = useState<string | null>(null);
  const [panel, setPanel] = useState<'emoji' | 'gif' | null>(null);
  const [saving, setSaving] = useState(false);
  const [voice, setVoice] = useState<RecordedVoice | null>(null);
  const recorder = useVoiceRecorder({
    roomId: 'user-note',
    maxMs: NOTE_VOICE_MAX_MS,
    // Ghi âm thay cho GIF (ghi chú ghi âm chỉ kèm chữ)
    onDone: (blob, durationMs) => {
      setGifUrl(null);
      setVoice({ blob, url: URL.createObjectURL(blob), durationMs });
    },
  });
  const recording = recorder.state === 'recording';

  useEffect(() => {
    if (open) {
      setText('');
      setGifUrl(null);
      setPanel(null);
      setVoice(null);
    }
  }, [open]);

  // Bỏ ghi âm, ghi lại hoặc đóng khung: giải phóng blob của bản ghi cũ
  useEffect(() => () => {
    if (voice) {
      URL.revokeObjectURL(voice.url);
    }
  }, [voice]);

  const canShare = Boolean(text.trim() || gifUrl || voice) && !saving && !recording;

  async function share() {
    if (!canShare) {
      return;
    }
    setSaving(true);
    try {
      if (voice) {
        await api.postVoiceNote(voice.blob, text.trim());
      } else {
        await api.saveMyNote({ text: text.trim(), ...(gifUrl ? { gifUrl } : {}) });
      }
      await queryClient.invalidateQueries({ queryKey: queryKeys.userNotes });
      message.success('Đã chia sẻ ghi chú');
      onClose();
    } catch (err) {
      message.error(errorText(err, 'Không chia sẻ được ghi chú'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      title="Ghi chú mới"
      onCancel={() => {
        recorder.cancel();
        onClose();
      }}
      destroyOnHidden
      width={420}
      footer={
        <Button type="primary" disabled={!canShare} loading={saving} onClick={() => void share()}>
          Chia sẻ
        </Button>
      }
    >
      <div className="note-compose">
        <div className="note-compose-bubble">
          {gifUrl ? (
            <span className="note-compose-gif">
              <img src={fileSrc(gifUrl)} alt="GIF" />
              <button type="button" aria-label="Bỏ GIF" onClick={() => setGifUrl(null)}>
                <CloseOutlined />
              </button>
            </span>
          ) : null}
          <Input.TextArea
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={NOTE_TEXT_MAX}
            autoSize={{ minRows: 1, maxRows: 3 }}
            placeholder="Chia sẻ suy nghĩ…"
            variant="borderless"
            autoFocus
            onPressEnter={(e) => {
              if (!e.shiftKey && !isImeComposing(e)) {
                e.preventDefault();
                void share();
              }
            }}
          />
        </div>
        <UserAvatar size={96} src={user.avatarUrl} name={user.name} zoomable={false} className="avatar-initials" />
        {recording ? (
          <VoiceRecorderBar
            elapsedMs={recorder.elapsedMs}
            maxMs={NOTE_VOICE_MAX_MS}
            sendLabel="Xong"
            onCancel={recorder.cancel}
            onSend={recorder.stop}
          />
        ) : voice ? (
          <div className="note-compose-voice">
            <VoiceBubble url={voice.url} durationMs={voice.durationMs} />
            <Button type="text" icon={<CloseOutlined />} aria-label="Bỏ ghi âm" onClick={() => setVoice(null)} />
          </div>
        ) : null}
        <div className="note-compose-tools">
          {recorder.supported ? (
            <Button
              shape="circle"
              size="large"
              icon={<AudioOutlined />}
              aria-label={voice ? 'Ghi âm lại' : 'Ghi âm'}
              title={`Ghi âm tối đa ${NOTE_VOICE_MAX_MS / 1000} giây`}
              disabled={recording}
              onClick={() => {
                setPanel(null);
                void recorder.start();
              }}
            />
          ) : null}
          <Button
            shape="circle"
            size="large"
            icon={<GifOutlined />}
            aria-label="Chọn GIF"
            onClick={() => setPanel((cur) => (cur === 'gif' ? null : 'gif'))}
          />
          <Button
            shape="circle"
            size="large"
            icon={<SmileOutlined />}
            aria-label="Chọn emoji"
            onClick={() => setPanel((cur) => (cur === 'emoji' ? null : 'emoji'))}
          />
        </div>
        {panel ? (
          <StickerPanel
            key={panel}
            className="note-sticker-panel"
            initialTab={panel}
            onClose={() => setPanel(null)}
            onEmoji={(emoji) => setText((cur) => ((cur + emoji).length <= NOTE_TEXT_MAX ? cur + emoji : cur))}
            onGif={(url) => {
              setGifUrl(url);
              setVoice(null);
              setPanel(null);
            }}
          />
        ) : null}
        <p className="note-compose-hint">Mọi người trong công ty xem được ghi chú của bạn trong 24 giờ.</p>
      </div>
    </Modal>
  );
}
