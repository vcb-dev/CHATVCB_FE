import { Input, Modal } from 'antd';
import { useEffect, useState } from 'react';
import { isImeComposing } from '@/lib/keyboard';
import { COLUMN_NAME_MAX } from '@/lib/spacesConstants';

/** Small prompt for a column name (add or rename). `onSave` resolves true when saved. */
export function ColumnNameModal(props: {
  open: boolean;
  title: string;
  initial?: string;
  onClose: () => void;
  onSave: (name: string) => Promise<boolean>;
}) {
  const { open, initial } = props;
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setName(initial ?? '');
    }
  }, [open, initial]);

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      return;
    }
    setSaving(true);
    const ok = await props.onSave(trimmed);
    setSaving(false);
    if (ok) {
      props.onClose();
    }
  };

  return (
    <Modal
      open={open}
      title={props.title}
      okText="Lưu"
      cancelText="Hủy"
      confirmLoading={saving}
      okButtonProps={{ disabled: !name.trim() }}
      onOk={() => void save()}
      onCancel={props.onClose}
      destroyOnHidden
    >
      <Input
        className="space-column-name-input"
        autoFocus
        maxLength={COLUMN_NAME_MAX}
        placeholder="Tên cột"
        value={name}
        onChange={(event) => setName(event.target.value)}
        onPressEnter={(event) => {
          if (!isImeComposing(event)) void save();
        }}
      />
    </Modal>
  );
}
