import { MoreOutlined } from '@ant-design/icons';
import { Button, Dropdown, Modal, message as antMessage } from 'antd';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type SyntheticEvent } from 'react';
import { api } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import { errorText } from '@/lib/errors';
import { todayLabel } from '@/lib/reports';
import type { ReportTemplateView, Room, RoomMember } from '@/types';
import { ReportStatsModal } from './ReportStatsModal';
import { ReportSubmitModal } from './ReportSubmitModal';
import { ReportTemplateModal } from './ReportTemplateModal';

function stop(event: SyntheticEvent) {
  event.stopPropagation();
}

export function GroupReportsCard({
  room,
  currentUserId: _currentUserId,
  members,
  onJumpMessage,
}: {
  room: Room;
  currentUserId: string;
  members: RoomMember[];
  onJumpMessage: (id: string, createdAt: string) => void;
}) {
  const queryClient = useQueryClient();
  const canManage = room.myRole === 'owner' || room.myRole === 'admin';
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<ReportTemplateView | null>(null);
  const [submitting, setSubmitting] = useState<ReportTemplateView | null>(null);
  const [statsTarget, setStatsTarget] = useState<ReportTemplateView | null>(null);

  const { data: templates = [], isPending, isError } = useQuery({
    queryKey: queryKeys.reportTemplates(room.id),
    queryFn: () => api.listReportTemplates(room.id),
    enabled: Boolean(room.id),
  });

  const activeSubmit = submitting
    ? (templates.find((t) => t.id === submitting.id) ?? submitting)
    : null;
  const activeStats = statsTarget
    ? (templates.find((t) => t.id === statsTarget.id) ?? statsTarget)
    : null;

  const handleTogglePause = async (template: ReportTemplateView) => {
    try {
      if (template.pausedAt) {
        await api.resumeReportTemplate(template.id);
        antMessage.success('Đã tiếp tục báo cáo.');
      } else {
        await api.pauseReportTemplate(template.id);
        antMessage.success('Đã tạm dừng báo cáo.');
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.reportTemplates(room.id) });
    } catch (err) {
      antMessage.error(errorText(err, 'Không cập nhật được trạng thái báo cáo.'));
    }
  };

  const handleDelete = (template: ReportTemplateView) => {
    Modal.confirm({
      title: 'Xoá báo cáo?',
      content: `Xoá báo cáo “${template.title}”? Toàn bộ bài đã nộp và thống kê sẽ mất, thẻ trong chat chỉ còn dạng chữ.`,
      okText: 'Xoá',
      cancelText: 'Huỷ',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await api.deleteReportTemplate(template.id);
          void queryClient.invalidateQueries({ queryKey: queryKeys.reportTemplates(room.id) });
          void queryClient.invalidateQueries({ queryKey: ['reportStats'] });
          antMessage.success('Đã xoá báo cáo.');
        } catch (err) {
          antMessage.error(errorText(err, 'Không xoá được báo cáo.'));
        }
      },
    });
  };

  return (
    <div className="report-drawer-card">
      {isPending ? (
        <p className="group-muted">Đang tải…</p>
      ) : isError ? (
        <p className="group-muted">Không tải được báo cáo</p>
      ) : templates.length === 0 ? (
        <p className="group-muted">Chưa có báo cáo định kỳ</p>
      ) : (
        <div className="group-board-list">
          {templates.map((template) => (
            <div
              key={template.id}
              className="board-row report-drawer-row"
              onClick={() => setStatsTarget(template)}
            >
              <div className="board-row-main">
                <div className="board-row-title">
                  {template.title}
                  {template.recipientIds.length > 0 ? (
                    <span className="report-drawer-private">Riêng tư</span>
                  ) : null}
                </div>
                <small>{todayLabel(template)}</small>
              </div>
              <div className="board-row-actions" onClick={stop}>
                {template.today?.iMustSubmit ? (
                  <Button
                    size="small"
                    type={template.today.mySubmission ? 'default' : 'primary'}
                    onClick={() => setSubmitting(template)}
                  >
                    {template.today.mySubmission ? 'Sửa bài' : 'Nộp'}
                  </Button>
                ) : null}
                {canManage ? (
                  <Dropdown
                    trigger={['click']}
                    menu={{
                      items: [
                        { key: 'edit', label: 'Sửa' },
                        { key: 'pause', label: template.pausedAt ? 'Tiếp tục' : 'Tạm dừng' },
                        { key: 'delete', label: 'Xoá', danger: true },
                      ],
                      onClick: ({ key }) => {
                        if (key === 'edit') {
                          setEditing(template);
                        } else if (key === 'pause') {
                          void handleTogglePause(template);
                        } else if (key === 'delete') {
                          handleDelete(template);
                        }
                      },
                    }}
                  >
                    <Button
                      type="text"
                      size="small"
                      icon={<MoreOutlined />}
                      aria-label="Thao tác báo cáo"
                    />
                  </Dropdown>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}

      {canManage ? (
        <div className="report-drawer-footer">
          <Button size="small" type="dashed" block onClick={() => setCreating(true)}>
            + Tạo báo cáo
          </Button>
        </div>
      ) : null}

      <span onClick={stop} onContextMenu={stop}>
        {/* Bản chụp lúc mở: mẫu tải lại khi có người nộp (room.reports) không được reset form đang sửa */}
        <ReportTemplateModal
          open={creating || Boolean(editing)}
          roomId={room.id}
          isForum={Boolean(room.isForum)}
          members={members}
          template={editing ?? undefined}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
        />
        {activeSubmit ? (
          <ReportSubmitModal
            open
            template={activeSubmit}
            onClose={() => setSubmitting(null)}
          />
        ) : null}
        {activeStats ? (
          <ReportStatsModal
            open
            template={activeStats}
            onClose={() => setStatsTarget(null)}
            onJumpMessage={onJumpMessage}
          />
        ) : null}
      </span>
    </div>
  );
}
