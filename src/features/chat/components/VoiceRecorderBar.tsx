import { Button } from 'antd';
import { SendOutlined } from '@ant-design/icons';
import { formatDuration } from '../utils/datetime';

type Props = {
  elapsedMs: number;
  onCancel: () => void;
  onSend: () => void;
  /** Ghi chú ghi âm: dừng để nghe lại ("Xong") thay vì gửi ngay; kèm mức tối đa sau thời gian */
  sendLabel?: string;
  maxMs?: number;
};

export function VoiceRecorderBar({ elapsedMs, onCancel, onSend, sendLabel = 'Gửi', maxMs }: Props) {
  return (
    <div className="voice-recorder-bar">
      <div className="voice-recorder-status">
        <span className="rec-dot" />
        <span className="rec-time">
          {formatDuration(elapsedMs)}
          {maxMs ? ` / ${formatDuration(maxMs)}` : ''}
        </span>
      </div>
      <div className="voice-recorder-actions">
        <Button type="text" onClick={onCancel}>
          Hủy
        </Button>
        <Button type="primary" icon={sendLabel === 'Gửi' ? <SendOutlined /> : undefined} onClick={onSend}>
          {sendLabel}
        </Button>
      </div>
    </div>
  );
}
