import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Modal, Select, Tabs, message } from 'antd';
import { useState } from 'react';
import { api } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import { errorText } from '@/lib/errors';
import { UserPicker } from '@/features/chat/components/UserPicker';

type Mode = 'people' | 'department';

/** Add people one by one, or everyone currently in a department (a one-off snapshot, not kept in sync). */
export function AddMembersModal(props: { open: boolean; spaceId: string; memberIds: string[]; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<Mode>('people');
  const [userIds, setUserIds] = useState<string[]>([]);
  const [departmentId, setDepartmentId] = useState<string>();
  const [saving, setSaving] = useState(false);
  const departments = useQuery({
    queryKey: queryKeys.spaceDepartments,
    queryFn: () => api.spaceDepartments(),
    enabled: props.open && mode === 'department',
  });
  const department = departments.data?.find((item) => item.id === departmentId);
  const ready = mode === 'people' ? userIds.length > 0 : Boolean(departmentId);

  const reset = () => {
    setMode('people');
    setUserIds([]);
    setDepartmentId(undefined);
  };

  const submit = async () => {
    setSaving(true);
    try {
      const { added } = await api.addSpaceMembers(
        props.spaceId,
        mode === 'people' ? { userIds } : { departmentId },
      );
      void message.success(added ? `Đã thêm ${added} người` : 'Những người này đã ở trong không gian');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.space(props.spaceId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.spaces, exact: true }),
      ]);
      props.onClose();
    } catch (err) {
      message.error(errorText(err, 'Không thêm được thành viên'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={props.open}
      title="Thêm thành viên"
      okText="Thêm"
      cancelText="Hủy"
      okButtonProps={{ disabled: !ready }}
      confirmLoading={saving}
      onOk={() => void submit()}
      onCancel={props.onClose}
      afterClose={reset}
      destroyOnHidden
      className="space-add-members"
    >
      <Tabs
        activeKey={mode}
        onChange={(key) => setMode(key as Mode)}
        items={[
          {
            key: 'people',
            label: 'Chọn người',
            children: <UserPicker mode="multi" selected={userIds} exclude={props.memberIds} onChange={setUserIds} />,
          },
          {
            key: 'department',
            label: 'Cả phòng ban',
            children: (
              <div className="space-add-dept-pane">
                <Select
                  className="space-add-dept"
                  showSearch
                  optionFilterProp="label"
                  placeholder="Chọn phòng ban"
                  loading={departments.isPending}
                  value={departmentId}
                  onChange={setDepartmentId}
                  options={(departments.data ?? []).map((item) => ({ value: item.id, label: item.name }))}
                  notFoundContent={departments.isError ? errorText(departments.error, 'Không tải được phòng ban') : undefined}
                />
                {department && (
                  <div className="space-add-dept-hint">
                    Thêm {department.memberCount} người đang ở {department.name}. Người đã ở không gian sẽ được bỏ qua;
                    người vào phòng ban sau này không tự được thêm.
                  </div>
                )}
              </div>
            ),
          },
        ]}
      />
    </Modal>
  );
}
