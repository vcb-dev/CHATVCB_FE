import { CheckSquareFilled, UserOutlined, WarningOutlined } from '@ant-design/icons';
import { UserAvatar } from '@/components/UserAvatar';
import type { SpaceIssue } from '../types';
import { dueLabel } from '../utils/board';
import { PriorityIcon } from './PriorityIcon';

/** Card body shared by the board column and the drag overlay. */
export function IssueCard(props: { issue: SpaceIssue; overdue: boolean; dragging?: boolean }) {
  const { issue } = props;
  return (
    <div className={`space-card-body${props.dragging ? ' is-dragging' : ''}`}>
      <div className="space-card-title">{issue.title}</div>
      {issue.dueAt && (
        <div className={`space-card-due${props.overdue ? ' is-overdue' : ''}`}>
          {dueLabel(issue.dueAt)}
          {props.overdue && <WarningOutlined aria-label="Quá hạn" />}
        </div>
      )}
      <div className="space-card-foot">
        <CheckSquareFilled className="space-card-type" />
        <span className="space-card-key">{issue.key}</span>
        <span className="space-card-spacer" />
        <PriorityIcon priority={issue.priority} />
        {issue.assignee ? (
          <UserAvatar size={24} src={issue.assignee.avatarUrl} name={issue.assignee.name} zoomable={false} />
        ) : (
          <span className="space-card-unassigned" title="Chưa giao">
            <UserOutlined />
          </span>
        )}
      </div>
    </div>
  );
}
