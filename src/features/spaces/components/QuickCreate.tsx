import { PlusOutlined } from '@ant-design/icons';
import { Input } from 'antd';
import { useState } from 'react';
import { isImeComposing } from '@/lib/keyboard';
import { ISSUE_TITLE_MAX } from '@/lib/spacesConstants';

/** "+" at the bottom of a column: Enter creates and keeps the box open, Esc or clicking away closes it. */
export function QuickCreate(props: { onCreate: (title: string) => Promise<boolean> }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);

  const close = () => {
    setOpen(false);
    setValue('');
  };

  const submit = async () => {
    const title = value.trim();
    if (!title || busy) {
      return;
    }
    setBusy(true);
    const ok = await props.onCreate(title);
    setBusy(false);
    if (ok) {
      setValue('');
    }
  };

  if (!open) {
    return (
      <button type="button" className="space-quick-add" aria-label="Tạo việc" onClick={() => setOpen(true)}>
        <PlusOutlined />
      </button>
    );
  }
  return (
    <div className="space-quick-input">
      <Input.TextArea
        autoFocus
        autoSize={{ minRows: 2, maxRows: 5 }}
        maxLength={ISSUE_TITLE_MAX}
        placeholder="Cần làm gì? Nhấn Enter để tạo"
        value={value}
        // readOnly (not disabled) keeps the focus, so Enter/Esc keep working after a save
        readOnly={busy}
        onChange={(event) => setValue(event.target.value)}
        onPressEnter={(event) => {
          // Enter that commits a Telex/VNI word (Safari: keyCode 229) is not "create"
          if (isImeComposing(event)) {
            return;
          }
          event.preventDefault();
          void submit();
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            close();
          }
        }}
        onBlur={() => {
          if (!busy) {
            close();
          }
        }}
      />
    </div>
  );
}
