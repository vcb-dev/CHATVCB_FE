import { useEffect, useState } from 'react';
import { InputNumber, Modal, Radio, Select, Space } from 'antd';
import {
  MESSAGE_EXPIRY_MAX_SEC,
  MESSAGE_EXPIRY_MIN_SEC,
  MESSAGE_EXPIRY_OPTIONS,
  MESSAGE_EXPIRY_UNITS,
} from '@/lib/messageExpiryConstants';
import { expiryLabel } from '../utils/expiry';

const CUSTOM = 'custom';

type Choice = number | typeof CUSTOM;

/** Tách một mức giây thành số + đơn vị lớn nhất chia hết (90 → 90 giây, 7200 → 2 giờ). */
function splitSeconds(seconds: number): { amount: number; unit: number } {
  const unit = MESSAGE_EXPIRY_UNITS.find((item) => seconds % item.seconds === 0)?.seconds ?? 1;
  return { amount: seconds / unit, unit };
}

function initialChoice(value: number | null): Choice {
  if (!value) {
    return 0;
  }
  return MESSAGE_EXPIRY_OPTIONS.some((option) => option.seconds === value) ? value : CUSTOM;
}

/** Chọn thời gian tự hủy cho các tin gửi sau đó (0 = tắt): một mức có sẵn hoặc tự nhập số + đơn vị. */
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
  const [selected, setSelected] = useState<Choice>(() => initialChoice(value));
  const [amount, setAmount] = useState<number | null>(() => (value ? splitSeconds(value).amount : 15));
  const [unit, setUnit] = useState<number>(() => (value ? splitSeconds(value).unit : 1));

  useEffect(() => {
    if (open) {
      setSelected(initialChoice(value));
      const split = value ? splitSeconds(value) : { amount: 15, unit: 1 };
      setAmount(split.amount);
      setUnit(split.unit);
    }
  }, [open, value]);

  const customSeconds = amount ? amount * unit : 0;
  const customError =
    selected !== CUSTOM
      ? ''
      : customSeconds < MESSAGE_EXPIRY_MIN_SEC
        ? `Ngắn nhất ${expiryLabel(MESSAGE_EXPIRY_MIN_SEC)}.`
        : customSeconds > MESSAGE_EXPIRY_MAX_SEC
          ? `Dài nhất ${expiryLabel(MESSAGE_EXPIRY_MAX_SEC)}.`
          : '';

  return (
    <Modal
      title="Tin nhắn tự hủy"
      open={open}
      okText="Áp dụng"
      cancelText="Hủy"
      okButtonProps={{ disabled: Boolean(customError) }}
      onOk={() => onPick(selected === CUSTOM ? customSeconds : selected || null)}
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
          <Radio value={CUSTOM}>Tùy chỉnh</Radio>
        </Space>
      </Radio.Group>
      {selected === CUSTOM ? (
        <div className="expiry-custom">
          <Space.Compact>
            <InputNumber
              autoFocus
              min={1}
              precision={0}
              value={amount}
              onChange={setAmount}
              status={customError ? 'error' : undefined}
              aria-label="Số"
            />
            <Select
              value={unit}
              onChange={setUnit}
              options={MESSAGE_EXPIRY_UNITS.map((item) => ({ value: item.seconds, label: item.label }))}
              popupMatchSelectWidth={false}
              aria-label="Đơn vị"
            />
          </Space.Compact>
          {customError ? <div className="expiry-custom-error">{customError}</div> : null}
        </div>
      ) : null}
    </Modal>
  );
}
