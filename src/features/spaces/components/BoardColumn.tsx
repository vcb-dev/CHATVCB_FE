import { CheckCircleFilled, EllipsisOutlined, ShrinkOutlined } from '@ant-design/icons';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Dropdown, type MenuProps } from 'antd';
import type { SpaceColumn, SpaceIssue } from '../types';
import { QuickCreate } from './QuickCreate';
import { SortableIssueCard } from './SortableIssueCard';

export type ColumnMenuAction = 'rename' | 'done' | 'delete';

/** One board column: drop target + sortable list of cards + quick create. Collapsed: a narrow bar. */
export function BoardColumn(props: {
  column: SpaceColumn;
  issues: SpaceIssue[];
  overdueIds: Set<string>;
  collapsed: boolean;
  isAdmin: boolean;
  /** Total issues of the column (unfiltered): a column can only be deleted when empty */
  totalCount: number;
  onToggle: () => void;
  onOpenIssue: (issueId: string) => void;
  onCreate: (title: string) => Promise<boolean>;
  onMenu: (action: ColumnMenuAction) => void;
}) {
  const { column } = props;
  const { setNodeRef, isOver } = useDroppable({ id: column.id });

  if (props.collapsed) {
    return (
      <section
        ref={setNodeRef}
        className={`space-col is-collapsed${isOver ? ' is-over' : ''}`}
        data-column-id={column.id}
        role="button"
        tabIndex={0}
        aria-label={`Mở rộng cột ${column.name}`}
        onClick={props.onToggle}
        onKeyDown={(event) => {
          if (event.key === 'Enter') props.onToggle();
        }}
      >
        <span className="space-col-name">{column.name}</span>
        <span className="space-col-count">{props.issues.length}</span>
      </section>
    );
  }

  const menu: MenuProps['items'] = [
    { key: 'rename', label: 'Đổi tên' },
    { key: 'done', label: 'Đặt làm cột Hoàn thành', disabled: column.isDone },
    {
      key: 'delete',
      label: props.totalCount ? 'Xoá cột (chuyển hết việc trước)' : 'Xoá cột',
      danger: true,
      disabled: column.isDone || props.totalCount > 0,
    },
  ];

  return (
    <section className={`space-col${isOver ? ' is-over' : ''}`} data-column-id={column.id}>
      <header className="space-col-head">
        <span className="space-col-name">{column.name}</span>
        <span className="space-col-count">{props.issues.length}</span>
        {column.isDone && <CheckCircleFilled className="space-col-done" aria-label="Cột Hoàn thành" title="Cột Hoàn thành" />}
        <span className="space-col-spacer" />
        <button type="button" className="space-col-toggle" aria-label="Thu gọn cột" title="Thu gọn" onClick={props.onToggle}>
          <ShrinkOutlined rotate={45} />
        </button>
        {props.isAdmin && (
          <Dropdown
            trigger={['click']}
            menu={{ items: menu, onClick: ({ key }) => props.onMenu(key as ColumnMenuAction) }}
          >
            <button type="button" className="space-col-menu" aria-label={`Tuỳ chọn cột ${column.name}`}>
              <EllipsisOutlined />
            </button>
          </Dropdown>
        )}
      </header>
      <div ref={setNodeRef} className="space-col-list">
        <SortableContext items={props.issues.map((issue) => issue.id)} strategy={verticalListSortingStrategy}>
          {props.issues.map((issue) => (
            <SortableIssueCard
              key={issue.id}
              issue={issue}
              overdue={props.overdueIds.has(issue.id)}
              onOpen={props.onOpenIssue}
            />
          ))}
        </SortableContext>
        <QuickCreate onCreate={props.onCreate} />
      </div>
    </section>
  );
}
