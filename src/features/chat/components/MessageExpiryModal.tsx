import { useEffect, useState } from 'react';
import { Modal, Radio, Space } from 'antd';
import { MESSAGE_EXPIRY_OPTIONS } from '@/lib/messageExpiryConstants';

/** Chọn thời gian tự hủy cho các tin gửi sau đó (0 = tắt). */
export function MessageExpiryModal({
  open,
  value,
  onPick,
  onCancel,
}: {
  open: boolean;
  value: number | null;
  onPick: (seconds: number | null) => void;
  onCancel: () => void;
}) {
  const [selected, setSelected] = useState<number>(value ?? 0);

  useEffect(() => {
    if (open) {
      setSelected(value ?? 0);
    }
  }, [open, value]);

  return (
    <Modal
      title="Tin nhắn tự hủy"
      open={open}
      okText="Áp dụng"
      cancelText="Hủy"
      onOk={() => onPick(selected || null)}
      onCancel={onCancel}
      destroyOnHidden
    >
      <p className="expiry-modal-hint">Tin bạn gửi trong cuộc trò chuyện này sẽ tự hủy với mọi người sau:</p>
      <Radio.Group value={selected} onChange={(e) => setSelected(e.target.value)}>
        <Space orientation="vertical">
          <Radio value={0}>Tắt</Radio>
          {MESSAGE_EXPIRY_OPTIONS.map((option) => (
            <Radio key={option.seconds} value={option.seconds}>
              {option.label}
            </Radio>
          ))}
        </Space>
      </Radio.Group>
    </Modal>
  );
}
