import { LogoutOutlined } from '@ant-design/icons';
import { useQueryClient } from '@tanstack/react-query';
import { Button, Input, Modal, Segmented, message } from 'antd';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import { errorText } from '@/lib/errors';
import { SPACE_KIND_LABEL, SPACE_KIND_ORDER, SPACE_NAME_MAX } from '@/lib/spacesConstants';
import type { ColumnActions } from '../hooks/useSpaceBoard';
import type { SpaceDetail, SpaceIssue, SpaceKind } from '../types';
import { DeleteSpaceModal } from './DeleteSpaceModal';
import { SettingsColumns } from './SettingsColumns';
import { SettingsMembers } from './SettingsMembers';

const KIND_OPTIONS = SPACE_KIND_ORDER.map((kind) => ({ value: kind, label: SPACE_KIND_LABEL[kind] }));

function Section(props: { title: string; className: string; children: ReactNode }) {
  return (
    <section className={`space-settings-section ${props.className}`}>
      <h2 className="space-settings-title">{props.title}</h2>
      {props.children}
    </section>
  );
}

/** Settings tab: everyone sees it; only admins can change things. Members can leave. */
export function SpaceSettings(props: {
  detail: SpaceDetail;
  issues: SpaceIssue[];
  userId: string;
  columnActions: ColumnActions;
  onLeft: () => void;
  onDeleted: () => void;
}) {
  const { detail, userId } = props;
  const queryClient = useQueryClient();
  const isAdmin = detail.myRole === 'admin';
  const [name, setName] = useState(detail.name);
  const [deleting, setDeleting] = useState(false);
  useEffect(() => setName(detail.name), [detail.name]);
  const counts = useMemo(() => {
    const result: Record<string, number> = {};
    for (const issue of props.issues) result[issue.columnId] = (result[issue.columnId] ?? 0) + 1;
    return result;
  }, [props.issues]);

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.space(detail.id) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.spaces, exact: true }),
    ]);

  const saveInfo = async (patch: { name?: string; kind?: SpaceKind }) => {
    try {
      await api.updateSpace(detail.id, patch);
      await refresh();
    } catch (err) {
      message.error(errorText(err, 'Không lưu được thông tin không gian'));
      setName(detail.name);
    }
  };

  const leave = () =>
    Modal.confirm({
      title: `Rời ${detail.name}?`,
      content: 'Bạn sẽ không thấy bảng và các việc của không gian này nữa.',
      okText: 'Rời',
      okType: 'danger',
      cancelText: 'Hủy',
      onOk: async () => {
        try {
          await api.removeSpaceMember(detail.id, userId);
          await queryClient.invalidateQueries({ queryKey: queryKeys.spaces, exact: true });
          props.onLeft();
        } catch (err) {
          message.error(errorText(err, 'Không rời được không gian'));
        }
      },
    });

  const removeSpace = async () => {
    try {
      await api.deleteSpace(detail.id);
      await queryClient.invalidateQueries({ queryKey: queryKeys.spaces, exact: true });
      props.onDeleted();
      return true;
    } catch (err) {
      message.error(errorText(err, 'Không xoá được không gian'));
      return false;
    }
  };

  return (
    <div className="space-settings">
      <Section title="Thông tin" className="space-settings-info">
        <div className="space-settings-row">
          <span className="space-settings-label">Tên</span>
          {isAdmin ? (
            <div className="space-settings-name-row">
              <Input
                className="space-settings-name"
                maxLength={SPACE_NAME_MAX}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
              <Button
                type="primary"
                disabled={!name.trim() || name.trim() === detail.name}
                onClick={() => void saveInfo({ name: name.trim() })}
              >
                Lưu
              </Button>
            </div>
          ) : (
            <span>{detail.name}</span>
          )}
        </div>
        <div className="space-settings-row">
          <span className="space-settings-label">Loại</span>
          <Segmented<SpaceKind>
            className="space-settings-kind"
            options={KIND_OPTIONS}
            value={detail.kind}
            disabled={!isAdmin}
            onChange={(kind) => void saveInfo({ kind })}
          />
        </div>
        <div className="space-settings-row">
          <span className="space-settings-label">Mã</span>
          <span className="space-settings-key">{detail.key}</span>
        </div>
      </Section>

      <Section title="Cột của bảng" className="space-settings-columns">
        <SettingsColumns columns={detail.columns} counts={counts} isAdmin={isAdmin} actions={props.columnActions} />
      </Section>

      <Section title={`Thành viên (${detail.members.length})`} className="space-settings-members">
        <SettingsMembers detail={detail} userId={userId} />
      </Section>

      <Section title="Khác" className="space-settings-danger">
        <div className="space-settings-actions">
          <Button icon={<LogoutOutlined />} className="space-settings-leave" onClick={leave}>
            Rời không gian
          </Button>
          {isAdmin && (
            <Button danger onClick={() => setDeleting(true)}>
              Xoá không gian
            </Button>
          )}
        </div>
      </Section>
      <DeleteSpaceModal
        open={deleting}
        spaceName={detail.name}
        onClose={() => setDeleting(false)}
        onConfirm={removeSpace}
      />
    </div>
  );
}
