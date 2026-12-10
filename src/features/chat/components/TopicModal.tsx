import { SmileOutlined } from '@ant-design/icons';
import { Button, Form, Input, Modal, Switch, message } from 'antd';
import { useState } from 'react';
import { errorText } from '@/lib/errors';
import { TOPIC_ICON_MAX, TOPIC_TITLE_MAX } from '@/lib/topicConstants';
import type { RoomTopic } from '@/types';
import { StickerPanel } from './StickerButton';

export function TopicModal({ topic, onSave, onClose }: {
  topic: RoomTopic | null;
  onSave: (title: string, iconEmoji: string, closed?: boolean) => Promise<void>;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(topic?.title ?? '');
  const [iconEmoji, setIconEmoji] = useState(topic?.iconEmoji ?? '');
  const [closed, setClosed] = useState(Boolean(topic?.closedAt));
  const [showEmoji, setShowEmoji] = useState(false);
  const [saving, setSaving] = useState(false);
  const name = title.trim();
  const titleLimit = [...name].length > TOPIC_TITLE_MAX;
  const emojiLimit = [...iconEmoji].length > TOPIC_ICON_MAX;
  const valid = name.length > 0 && !titleLimit && !emojiLimit;

  const submit = async () => {
    if (!valid || saving) return;
    setSaving(true);
    try {
      await onSave(name, iconEmoji, topic ? closed : undefined);
    } catch (error) {
      message.error(errorText(error, 'Không lưu được chủ đề.'));
      setSaving(false);
    }
  };

  return (
    <Modal open title={topic ? 'Sửa chủ đề' : 'Tạo chủ đề'} onCancel={onClose}
      onOk={() => void submit()} okText={topic ? 'Lưu' : 'Tạo'} cancelText="Hủy"
      confirmLoading={saving} okButtonProps={{ disabled: !valid }}>
      <Form layout="vertical" onFinish={() => void submit()}>
        <Form.Item label="Tên chủ đề" htmlFor="chat-topic-title" required
          validateStatus={titleLimit ? 'error' : undefined}
          help={titleLimit ? `Tên chủ đề tối đa ${TOPIC_TITLE_MAX} ký tự.` : undefined}>
          <Input id="chat-topic-title" autoFocus value={title}
            onChange={(event) => setTitle(event.target.value)} />
        </Form.Item>
        <Form.Item label="Biểu tượng" htmlFor="chat-topic-emoji"
          validateStatus={emojiLimit ? 'error' : undefined}
          help={emojiLimit ? `Biểu tượng tối đa ${TOPIC_ICON_MAX} ký tự.` : undefined}>
          <div className="chat-topic-emoji-picker">
            <Input id="chat-topic-emoji" value={iconEmoji} allowClear
              onChange={(event) => setIconEmoji(event.target.value)} />
            <Button icon={<SmileOutlined />} aria-label="Chọn emoji" onClick={() => setShowEmoji(!showEmoji)} />
            {showEmoji ? (
              <StickerPanel onClose={() => setShowEmoji(false)} onEmoji={(emoji) => {
                setIconEmoji(emoji);
                setShowEmoji(false);
              }} />
            ) : null}
          </div>
        </Form.Item>
        {topic ? (
          <Form.Item label="Đóng chủ đề">
            <Switch aria-label="Đóng chủ đề" checked={closed} onChange={setClosed} />
          </Form.Item>
        ) : null}
      </Form>
    </Modal>
  );
}
