import { FilterOutlined, SearchOutlined, UserOutlined } from '@ant-design/icons';
import { Badge, Button, Checkbox, Input, Popover } from 'antd';
import { UserAvatar } from '@/components/UserAvatar';
import { PRIORITY_LABEL, PRIORITY_ORDER, TOOLBAR_AVATARS } from '@/lib/spacesConstants';
import type { IssuePriority, SpaceMember } from '../types';
import { EMPTY_FILTER, filterActive, type BoardFilter } from '../utils/board';

const PRIORITY_OPTIONS = PRIORITY_ORDER.map((value) => ({ value, label: PRIORITY_LABEL[value] }));

function MemberChip(props: { member: SpaceMember; active: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      className={`space-member-chip${props.active ? ' is-active' : ''}`}
      data-user-id={props.member.id}
      aria-pressed={props.active}
      aria-label={`Lọc việc của ${props.member.name}`}
      title={props.member.name}
      onClick={props.onToggle}
    >
      <UserAvatar size={32} src={props.member.avatarUrl} name={props.member.name} zoomable={false} />
    </button>
  );
}

/** Search, member avatars (toggle assignee filter, like Jira) and the filter popover. */
export function BoardToolbar(props: {
  members: SpaceMember[];
  filter: BoardFilter;
  onChange: (filter: BoardFilter) => void;
}) {
  const { filter, onChange } = props;
  const shown = props.members.slice(0, TOOLBAR_AVATARS);
  const rest = props.members.slice(TOOLBAR_AVATARS);
  const toggleMember = (userId: string) =>
    onChange({
      ...filter,
      assigneeIds: filter.assigneeIds.includes(userId)
        ? filter.assigneeIds.filter((id) => id !== userId)
        : [...filter.assigneeIds, userId],
    });
  const extraCount = filter.priorities.length + (filter.overdue ? 1 : 0) + (filter.mine ? 1 : 0);

  return (
    <div className="space-toolbar">
      <Input
        className="space-search"
        allowClear
        prefix={<SearchOutlined />}
        placeholder="Tìm trên bảng"
        value={filter.text}
        onChange={(event) => onChange({ ...filter, text: event.target.value })}
      />
      <div className="space-members" role="group" aria-label="Lọc theo người nhận">
        <button
          type="button"
          className={`space-member-chip is-unassigned${filter.unassigned ? ' is-active' : ''}`}
          aria-pressed={filter.unassigned}
          aria-label="Lọc việc chưa giao"
          title="Chưa giao"
          onClick={() => onChange({ ...filter, unassigned: !filter.unassigned })}
        >
          <UserOutlined />
        </button>
        {shown.map((member) => (
          <MemberChip
            key={member.id}
            member={member}
            active={filter.assigneeIds.includes(member.id)}
            onToggle={() => toggleMember(member.id)}
          />
        ))}
        {rest.length > 0 && (
          <Popover
            trigger="click"
            placement="bottomLeft"
            content={
              <div className="space-members-more">
                {rest.map((member) => (
                  <Checkbox
                    key={member.id}
                    checked={filter.assigneeIds.includes(member.id)}
                    onChange={() => toggleMember(member.id)}
                  >
                    <UserAvatar size={20} src={member.avatarUrl} name={member.name} zoomable={false} /> {member.name}
                  </Checkbox>
                ))}
              </div>
            }
          >
            <button type="button" className="space-member-more" aria-label={`Thêm ${rest.length} người`}>
              +{rest.length}
            </button>
          </Popover>
        )}
      </div>
      <Popover
        trigger="click"
        placement="bottomLeft"
        content={
          <div className="space-filter-panel">
            <div className="space-filter-title">Độ ưu tiên</div>
            <Checkbox.Group<IssuePriority>
              options={PRIORITY_OPTIONS}
              value={filter.priorities}
              onChange={(priorities) => onChange({ ...filter, priorities })}
            />
            <div className="space-filter-title">Khác</div>
            <Checkbox checked={filter.overdue} onChange={(event) => onChange({ ...filter, overdue: event.target.checked })}>
              Quá hạn
            </Checkbox>
            <Checkbox checked={filter.mine} onChange={(event) => onChange({ ...filter, mine: event.target.checked })}>
              Việc của tôi
            </Checkbox>
          </div>
        }
      >
        <Badge count={extraCount} size="small">
          <Button className="space-filter-btn" icon={<FilterOutlined />}>
            Lọc
          </Button>
        </Badge>
      </Popover>
      {filterActive(filter) && (
        <Button type="link" onClick={() => onChange(EMPTY_FILTER)}>
          Xoá lọc
        </Button>
      )}
    </div>
  );
}
