import { useState } from 'react';
import { Button, Modal, Typography } from 'antd';
import { UserAvatar } from '@/components/UserAvatar';
import type { CloseFriend } from '@/types';
import { useCloseFriendActions, useCloseFriends } from '@/features/chat/hooks/useCloseFriends';
import { UserPicker } from '@/features/chat/components/UserPicker';

/**
 * Hồ sơ của mình: danh sách Bạn thân (riêng, một chiều). Bạn thân đứng đầu dải "Đang hoạt động"
 * và là những người duy nhất thấy ghi chú "Bạn thân" của mình.
 */
export function CloseFriends(props: { open: boolean; meId: string }) {
  const { friends, ids, isError, refetch } = useCloseFriends(props.open);
  const actions = useCloseFriendActions();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);

  async function run(id: string, action: () => Promise<boolean>) {
    setBusyId(id);
    try {
      await action();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="profile-blocked" aria-busy={friends === null && !isError}>
      <div className="profile-close-friends-head">
        <Typography.Text strong style={{ fontSize: 13 }}>
          Bạn thân{friends && friends.length > 0 ? ` (${friends.length})` : ''}
        </Typography.Text>
        <Button size="small" onClick={() => setPicking(true)} disabled={friends === null}>
          Thêm
        </Button>
      </div>
      {isError ? (
        <Typography.Paragraph type="secondary" style={{ margin: 0, fontSize: 12 }}>
          Không tải được danh sách bạn thân.{' '}
          <Typography.Link onClick={() => void refetch()}>Thử lại</Typography.Link>
        </Typography.Paragraph>
      ) : friends === null ? null : friends.length === 0 ? (
        <Typography.Paragraph type="secondary" style={{ margin: 0, fontSize: 12 }}>
          Chưa có bạn thân. Bạn thân luôn đứng đầu mục Đang hoạt động và xem được ghi chú dành cho bạn thân.
        </Typography.Paragraph>
      ) : (
        <ul className="blocked-list">
          {friends.map((friend) => (
            <li key={friend.id} className="blocked-item">
              <UserAvatar size={32} src={friend.avatarUrl} name={friend.name} zoomable={false} />
              <span className="blocked-name">{friend.name}</span>
              <Button
                size="small"
                loading={busyId === friend.id}
                onClick={() => void run(friend.id, () => actions.remove(friend))}
              >
                Bỏ
              </Button>
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={picking}
        title="Thêm bạn thân"
        onCancel={() => setPicking(false)}
        destroyOnHidden
        footer={
          <Button type="primary" onClick={() => setPicking(false)}>
            Xong
          </Button>
        }
      >
        <Typography.Paragraph type="secondary" style={{ fontSize: 12 }}>
          Chọn người để thêm. Họ không nhận được thông báo nào.
        </Typography.Paragraph>
        <UserPicker
          mode="single"
          exclude={[props.meId, ...ids]}
          onPick={(user) => {
            if (busyId) {
              return;
            }
            const person: CloseFriend = { id: user.id, name: user.name, avatarUrl: user.avatarUrl ?? '' };
            void run(user.id, () => actions.add([person]));
          }}
        />
      </Modal>
    </div>
  );
}
