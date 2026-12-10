import { PlusOutlined } from '@ant-design/icons';
import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from '@dnd-kit/core';
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { Modal } from 'antd';
import { useCallback, useMemo, useRef, useState } from 'react';
import { DRAG_POINTER_DISTANCE, DRAG_TOUCH_DELAY, DRAG_TOUCH_TOLERANCE } from '@/lib/spacesConstants';
import type { ColumnActions } from '../hooks/useSpaceBoard';
import { useCollapsedColumns } from '../hooks/useCollapsedColumns';
import type { SpaceColumn, SpaceDetail, SpaceIssue } from '../types';
import { groupByColumn, isOverdue, matchesFilter, neighbors, type BoardFilter } from '../utils/board';
import { BoardColumn, type ColumnMenuAction } from './BoardColumn';
import { ColumnNameModal } from './ColumnNameModal';
import { IssueCard } from './IssueCard';

/** Column id → issue ids top to bottom, as shown (after filtering). */
type Layout = Record<string, string[]>;

const KEYBOARD_CODES = { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] };

/** A click right after a drop is the end of the drag, not "open this issue". */
const CLICK_AFTER_DROP_MS = 250;

function columnOf(id: UniqueIdentifier, layout: Layout): string | undefined {
  const key = String(id);
  return key in layout ? key : Object.keys(layout).find((columnId) => layout[columnId].includes(key));
}

function sameOrder(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

/**
 * Jira-style board. While dragging, a temporary layout (`draft`) drives the columns so the card can
 * hop between columns; on drop the neighbours as shown are sent and the server computes the rank.
 * Socket updates to the dragged card only show after the drop, because the draft wins meanwhile.
 */
export function SpaceBoard(props: {
  detail: SpaceDetail;
  issues: SpaceIssue[];
  filter: BoardFilter;
  userId: string;
  onOpenIssue: (issueId: string) => void;
  onMove: (issueId: string, columnId: string, prevId: string | null, nextId: string | null) => Promise<void>;
  onCreate: (columnId: string, title: string) => Promise<boolean>;
  columnActions: ColumnActions;
}) {
  const { detail, issues, filter, userId, onOpenIssue, onMove, columnActions } = props;
  const isAdmin = detail.myRole === 'admin';
  const { collapsed, toggle } = useCollapsedColumns();
  const [draft, setDraft] = useState<Layout | null>(null);
  const draftRef = useRef<Layout | null>(null);
  draftRef.current = draft;
  const [activeId, setActiveId] = useState<string | null>(null);
  const droppedAt = useRef(0);
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState<SpaceColumn | null>(null);

  const doneColumnId = detail.columns.find((column) => column.isDone)?.id;
  const visible = useMemo(() => {
    const now = Date.now();
    return issues.filter((issue) => matchesFilter(issue, filter, { userId, doneColumnId, now }));
  }, [issues, filter, userId, doneColumnId]);
  const overdueIds = useMemo(() => {
    const now = Date.now();
    return new Set(visible.filter((issue) => isOverdue(issue, doneColumnId, now)).map((issue) => issue.id));
  }, [visible, doneColumnId]);
  const grouped = useMemo(() => groupByColumn(visible, detail.columns), [visible, detail.columns]);
  const totals = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const issue of issues) counts[issue.columnId] = (counts[issue.columnId] ?? 0) + 1;
    return counts;
  }, [issues]);
  const byId = useMemo(() => new Map(issues.map((issue) => [issue.id, issue])), [issues]);
  const shown = useMemo<Layout>(
    () => Object.fromEntries(Object.entries(grouped).map(([columnId, list]) => [columnId, list.map((i) => i.id)])),
    [grouped],
  );
  const layout = draft ?? shown;

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: DRAG_POINTER_DISTANCE } }),
    useSensor(TouchSensor, { activationConstraint: { delay: DRAG_TOUCH_DELAY, tolerance: DRAG_TOUCH_TOLERANCE } }),
    // Space picks a card up (Enter is kept for opening it, see SortableIssueCard)
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates, keyboardCodes: KEYBOARD_CODES }),
  );

  const handleDragStart = ({ active }: DragStartEvent) => {
    setActiveId(String(active.id));
    setDraft(shown);
  };

  // Crossing into another column: move the id there right away (at the hovered card, or at the end)
  const handleDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) {
      return;
    }
    setDraft((current) => {
      if (!current) {
        return current;
      }
      const from = columnOf(active.id, current);
      const to = columnOf(over.id, current);
      if (!from || !to || from === to) {
        return current;
      }
      const activeKey = String(active.id);
      const target = current[to];
      const overIndex = target.indexOf(String(over.id));
      let index = target.length;
      if (overIndex >= 0) {
        const translated = active.rect.current.translated;
        const below = translated ? translated.top > over.rect.top + over.rect.height / 2 : false;
        index = overIndex + (below ? 1 : 0);
      }
      return {
        ...current,
        [from]: current[from].filter((id) => id !== activeKey),
        [to]: [...target.slice(0, index), activeKey, ...target.slice(index)],
      };
    });
  };

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    droppedAt.current = Date.now();
    const current = draftRef.current;
    setDraft(null);
    setActiveId(null);
    const activeKey = String(active.id);
    const original = byId.get(activeKey);
    if (!current || !over || !original) {
      return;
    }
    const columnId = columnOf(activeKey, current);
    if (!columnId) {
      return;
    }
    let list = current[columnId];
    const overKey = String(over.id);
    if (overKey !== columnId && overKey !== activeKey && list.includes(overKey)) {
      list = arrayMove(list, list.indexOf(activeKey), list.indexOf(overKey));
    }
    if (original.columnId === columnId && sameOrder(shown[columnId] ?? [], list)) {
      return;
    }
    const placed = list.map((id) => byId.get(id)).filter((issue): issue is SpaceIssue => Boolean(issue));
    const { prevId, nextId } = neighbors(placed, activeKey);
    void onMove(activeKey, columnId, prevId, nextId);
  };

  const handleDragCancel = () => {
    setDraft(null);
    setActiveId(null);
  };

  const openIssue = useCallback(
    (issueId: string) => {
      if (Date.now() - droppedAt.current > CLICK_AFTER_DROP_MS) {
        onOpenIssue(issueId);
      }
    },
    [onOpenIssue],
  );

  const handleMenu = (column: SpaceColumn, action: ColumnMenuAction) => {
    if (action === 'rename') {
      setRenaming(column);
    } else if (action === 'done') {
      void columnActions.setDone(column.id);
    } else {
      Modal.confirm({
        title: `Xoá cột "${column.name}"?`,
        okText: 'Xoá',
        okType: 'danger',
        cancelText: 'Hủy',
        onOk: () => columnActions.remove(column.id),
      });
    }
  };

  const active = activeId ? byId.get(activeId) : undefined;

  return (
    <>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
      >
        <div className="space-board">
          {detail.columns.map((column) => (
            <BoardColumn
              key={column.id}
              column={column}
              issues={(layout[column.id] ?? [])
                .map((id) => byId.get(id))
                .filter((issue): issue is SpaceIssue => Boolean(issue))}
              overdueIds={overdueIds}
              collapsed={collapsed.includes(column.id)}
              isAdmin={isAdmin}
              totalCount={totals[column.id] ?? 0}
              onToggle={() => toggle(column.id)}
              onOpenIssue={openIssue}
              onCreate={(title) => props.onCreate(column.id, title)}
              onMenu={(action) => handleMenu(column, action)}
            />
          ))}
          {isAdmin && (
            <button type="button" className="space-add-col" aria-label="Thêm cột" title="Thêm cột" onClick={() => setAdding(true)}>
              <PlusOutlined />
            </button>
          )}
        </div>
        <DragOverlay>
          {active ? (
            <div className="space-card is-overlay">
              <IssueCard issue={active} overdue={isOverdue(active, doneColumnId, Date.now())} dragging />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
      <ColumnNameModal open={adding} title="Thêm cột" onClose={() => setAdding(false)} onSave={columnActions.add} />
      <ColumnNameModal
        open={Boolean(renaming)}
        title="Đổi tên cột"
        initial={renaming?.name}
        onClose={() => setRenaming(null)}
        onSave={(name) => (renaming ? columnActions.rename(renaming.id, name) : Promise.resolve(false))}
      />
    </>
  );
}
