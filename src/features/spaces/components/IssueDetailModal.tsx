import { CheckSquareFilled, DeleteOutlined } from '@ant-design/icons';
import { Button, Input, Modal, Select } from 'antd';
import { useEffect, useState, type ReactNode } from 'react';
import { UserAvatar } from '@/components/UserAvatar';
import { ISSUE_DESCRIPTION_MAX, ISSUE_TITLE_MAX, PRIORITY_LABEL, PRIORITY_ORDER } from '@/lib/spacesConstants';
import { isImeComposing } from '@/lib/keyboard';
import { formatDue } from '@/lib/tasks';
import type { IssuePriority, SpaceDetail, SpaceIssue, SpaceIssuePatch } from '../types';
import { toDateInput } from '../utils/board';
import { PriorityIcon } from './PriorityIcon';

const PRIORITY_OPTIONS = PRIORITY_ORDER.map((value) => ({
  value,
  label: (
    <span className="space-issue-option">
      <PriorityIcon priority={value} /> {PRIORITY_LABEL[value]}
    </span>
  ),
}));

function Field(props: { label: string; children: ReactNode }) {
  return (
    <div className="space-issue-field">
      <div className="space-issue-field-label">{props.label}</div>
      <div className="space-issue-field-value">{props.children}</div>
    </div>
  );
}

/**
 * Jira-like issue view. Every field saves as soon as it changes (title on Enter/blur, description on blur);
 * `onUpdate` throws on failure and the field goes back to the saved value.
 */
export function IssueDetailModal(props: {
  issue: SpaceIssue;
  detail: SpaceDetail;
  userId: string;
  onClose: () => void;
  onUpdate: (patch: SpaceIssuePatch) => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const { issue, detail, userId, onUpdate } = props;
  const [title, setTitle] = useState(issue.title);
  const [description, setDescription] = useState(issue.description);

  // Typing a date fires a change per segment (year 0002, 0020…): keep a draft, save on blur/Enter
  const due = toDateInput(issue.dueAt);
  const [dueDraft, setDueDraft] = useState(due);

  // Follow changes made elsewhere (socket, another tab)
  useEffect(() => setTitle(issue.title), [issue.title]);
  useEffect(() => setDescription(issue.description), [issue.description]);
  useEffect(() => setDueDraft(due), [due]);

  const save = async (patch: SpaceIssuePatch, revert?: () => void) => {
    try {
      await onUpdate(patch);
    } catch {
      revert?.();
    }
  };

  const saveTitle = () => {
    const next = title.trim();
    if (!next) {
      setTitle(issue.title);
      return;
    }
    if (next !== issue.title) {
      void save({ title: next }, () => setTitle(issue.title));
    }
  };

  const saveDescription = () => {
    if (description !== issue.description) {
      void save({ description }, () => setDescription(issue.description));
    }
  };

  const canDelete = issue.reporter.id === userId || detail.myRole === 'admin';
  const confirmDelete = () =>
    Modal.confirm({
      title: `Xoá việc ${issue.key}?`,
      content: 'Việc bị xoá không khôi phục được.',
      okText: 'Xoá',
      okType: 'danger',
      cancelText: 'Hủy',
      onOk: async () => {
        await props.onDelete();
        props.onClose();
      },
    });

  const saveDue = () => {
    if (dueDraft !== due) {
      void save({ dueDate: dueDraft || null }, () => setDueDraft(due));
    }
  };

  const memberOptions = detail.members.filter((member) => member.isActive).map((member) => ({
    value: member.id,
    label: (
      <span className="space-issue-option">
        <UserAvatar size={20} src={member.avatarUrl} name={member.name} zoomable={false} /> {member.name}
      </span>
    ),
  }));
  // The assignee may have left the space or been deactivated: still show who it is
  if (issue.assignee && !memberOptions.some((option) => option.value === issue.assignee?.id)) {
    memberOptions.push({ value: issue.assignee.id, label: <span className="space-issue-option">{issue.assignee.name}</span> });
  }

  return (
    <Modal
      open
      width={880}
      footer={null}
      onCancel={props.onClose}
      className="space-issue-modal"
      title={
        <span className="space-issue-key">
          <CheckSquareFilled className="space-card-type" /> {issue.key}
        </span>
      }
    >
      <div className="space-issue-layout">
        <div className="space-issue-main">
          <Input
            className="space-issue-title"
            variant="borderless"
            maxLength={ISSUE_TITLE_MAX}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            onPressEnter={(event) => {
              if (!isImeComposing(event)) event.currentTarget.blur();
            }}
            onBlur={saveTitle}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                setTitle(issue.title);
              }
            }}
          />
          <div className="space-issue-section">Mô tả</div>
          <Input.TextArea
            className="space-issue-desc"
            autoSize={{ minRows: 5, maxRows: 16 }}
            maxLength={ISSUE_DESCRIPTION_MAX}
            placeholder="Thêm mô tả…"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            onBlur={saveDescription}
          />
        </div>
        <aside className="space-issue-side">
          <Field label="Trạng thái">
            <Select
              className="space-issue-column"
              value={issue.columnId}
              options={detail.columns.map((column) => ({ value: column.id, label: column.name }))}
              onChange={(columnId: string) => void save({ columnId })}
            />
          </Field>
          <Field label="Người nhận">
            <Select
              className="space-issue-assignee"
              allowClear
              placeholder="Chưa giao"
              value={issue.assignee?.id}
              options={memberOptions}
              onChange={(assigneeId?: string) => void save({ assigneeId: assigneeId ?? null })}
            />
            {issue.assignee?.id !== userId && (
              <Button type="link" size="small" className="space-issue-assign-me" onClick={() => void save({ assigneeId: userId })}>
                Giao cho tôi
              </Button>
            )}
          </Field>
          <Field label="Độ ưu tiên">
            <Select<IssuePriority>
              className="space-issue-priority"
              value={issue.priority}
              options={PRIORITY_OPTIONS}
              onChange={(priority) => void save({ priority })}
            />
          </Field>
          <Field label="Hạn chót">
            <Input
              type="date"
              className="space-issue-due"
              value={dueDraft}
              onChange={(event) => setDueDraft(event.target.value)}
              onBlur={saveDue}
              onPressEnter={(event) => event.currentTarget.blur()}
            />
            {due && (
              <Button
                type="link"
                size="small"
                onClick={() => {
                  setDueDraft('');
                  void save({ dueDate: null }, () => setDueDraft(due));
                }}
              >
                Xoá hạn
              </Button>
            )}
          </Field>
          <Field label="Người tạo">
            <span className="space-issue-option">
              <UserAvatar size={20} src={issue.reporter.avatarUrl} name={issue.reporter.name} zoomable={false} />{' '}
              {issue.reporter.name}
            </span>
          </Field>
          <div className="space-issue-dates">
            <div>Tạo lúc {formatDue(issue.createdAt)}</div>
            <div>Cập nhật {formatDue(issue.updatedAt)}</div>
          </div>
          {canDelete && (
            <Button danger icon={<DeleteOutlined />} className="space-issue-delete" onClick={confirmDelete}>
              Xoá việc
            </Button>
          )}
        </aside>
      </div>
    </Modal>
  );
}
