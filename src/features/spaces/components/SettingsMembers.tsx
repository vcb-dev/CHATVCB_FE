import { UserAddOutlined, UserDeleteOutlined } from '@ant-design/icons';
import { useQueryClient } from '@tanstack/react-query';
import { Button, Modal, Select, Tag, message } from 'antd';
import { useState } from 'react';
import { api } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import { UserAvatar } from '@/components/UserAvatar';
import { errorText } from '@/lib/errors';
import { SPACE_ROLE_LABEL } from '@/lib/spacesConstants';
import type { SpaceDetail, SpaceRole } from '../types';
import { AddMembersModal } from './AddMembersModal';

const ROLE_OPTIONS = (Object.keys(SPACE_ROLE_LABEL) as SpaceRole[]).map((value) => ({
  value,
  label: SPACE_ROLE_LABEL[value],
}));

/** Member list; admins add people, change roles and remove members. */
export function SettingsMembers(props: { detail: SpaceDetail; userId: string }) {
  const { detail, userId } = props;
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const isAdmin = detail.myRole === 'admin';

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.space(detail.id) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.spaces, exact: true }),
    ]);

  const changeRole = async (memberId: string, role: SpaceRole) => {
    try {
      await api.updateSpaceMember(detail.id, memberId, role);
      await refresh();
    } catch (err) {
      message.error(errorText(err, 'Không đổi được vai trò'));
    }
  };

  const remove = (memberId: string, name: string) =>
    Modal.confirm({
      title: `Gỡ ${name} khỏi không gian?`,
      content: 'Các việc đang giao cho người này vẫn giữ nguyên.',
      okText: 'Gỡ',
      okType: 'danger',
      cancelText: 'Hủy',
      onOk: async () => {
        try {
          await api.removeSpaceMember(detail.id, memberId);
          await refresh();
        } catch (err) {
          message.error(errorText(err, 'Không gỡ được thành viên'));
        }
      },
    });

  return (
    <div className="space-settings-list">
      {detail.members.map((member) => (
        <div key={member.id} className="space-settings-member" data-user-id={member.id}>
          <UserAvatar size={32} src={member.avatarUrl} name={member.name} zoomable={false} />
          <span className="space-settings-member-name">
            {member.name}
            {member.id === userId && <span className="space-settings-you"> (bạn)</span>}
            {!member.isActive && <span className="space-settings-you"> · ngừng hoạt động</span>}
          </span>
          {isAdmin ? (
            <Select<SpaceRole>
              className="space-settings-role"
              value={member.role}
              options={ROLE_OPTIONS}
              onChange={(role) => void changeRole(member.id, role)}
            />
          ) : (
            <Tag>{SPACE_ROLE_LABEL[member.role]}</Tag>
          )}
          {isAdmin && member.id !== userId && (
            <Button
              type="text"
              danger
              className="space-settings-remove"
              aria-label={`Gỡ ${member.name}`}
              icon={<UserDeleteOutlined />}
              onClick={() => remove(member.id, member.name)}
            />
          )}
        </div>
      ))}
      {isAdmin && (
        <Button icon={<UserAddOutlined />} onClick={() => setAdding(true)}>
          Thêm người
        </Button>
      )}
      <AddMembersModal
        open={adding}
        spaceId={detail.id}
        memberIds={detail.members.map((member) => member.id)}
        onClose={() => setAdding(false)}
      />
    </div>
  );
}
