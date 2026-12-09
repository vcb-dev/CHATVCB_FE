import { Input, Modal } from 'antd';
import { useState } from 'react';

/** Deleting a space removes every column and issue: the admin must type the space name first. */
export function DeleteSpaceModal(props: {
  open: boolean;
  spaceName: string;
  onClose: () => void;
  onConfirm: () => Promise<boolean>;
}) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const confirm = async () => {
    setBusy(true);
    const ok = await props.onConfirm();
    setBusy(false);
    if (ok) {
      props.onClose();
    }
  };
  return (
    <Modal
      open={props.open}
      title="Xoá không gian?"
      okText="Xoá không gian"
      okButtonProps={{ danger: true, disabled: typed !== props.spaceName }}
      cancelText="Hủy"
      confirmLoading={busy}
      onOk={() => void confirm()}
      onCancel={props.onClose}
      afterClose={() => setTyped('')}
      destroyOnHidden
    >
      <p>
        Toàn bộ cột và việc của <strong>{props.spaceName}</strong> sẽ bị xoá và không khôi phục được. Gõ đúng tên không
        gian để xác nhận.
      </p>
      <Input className="space-delete-confirm" value={typed} placeholder={props.spaceName} onChange={(e) => setTyped(e.target.value)} />
    </Modal>
  );
}
