import { CloseOutlined, GifOutlined, SmileOutlined } from '@ant-design/icons';
import { Button, Input, Modal, message } from 'antd';
import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, fileSrc } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import { UserAvatar } from '@/components/UserAvatar';
import { errorText } from '@/lib/errors';
import { isImeComposing } from '@/lib/keyboard';
import { NOTE_TEXT_MAX } from '@/lib/userNoteConstants';
import type { User } from '@/types';
import { StickerPanel } from './StickerButton';

/** "Ghi chú mới" like Messenger: short text + emoji + GIF, visible company-wide for 24 hours. Posting replaces the current note. */
export function UserNoteComposer(props: { open: boolean; user: User; onClose: () => void }) {
  const { open, user, onClose } = props;
  const queryClient = useQueryClient();
  const [text, setText] = useState('');
  const [gifUrl, setGifUrl] = useState<string | null>(null);
  const [panel, setPanel] = useState<'emoji' | 'gif' | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setText('');
      setGifUrl(null);
      setPanel(null);
    }
  }, [open]);

  const canShare = Boolean(text.trim() || gifUrl) && !saving;

  async function share() {
    if (!canShare) {
      return;
    }
    setSaving(true);
    try {
      await api.saveMyNote({ text: text.trim(), ...(gifUrl ? { gifUrl } : {}) });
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
      onCancel={onClose}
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
        <div className="note-compose-tools">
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
              setPanel(null);
            }}
          />
        ) : null}
        <p className="note-compose-hint">Mọi người trong công ty xem được ghi chú của bạn trong 24 giờ.</p>
      </div>
    </Modal>
  );
}
