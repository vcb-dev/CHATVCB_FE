import { DeleteOutlined, HolderOutlined, PlusOutlined } from '@ant-design/icons';
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Button, Input, Modal, Radio, Tooltip } from 'antd';
import { useEffect, useState, type CSSProperties } from 'react';
import {
  COLUMN_NAME_MAX,
  DRAG_POINTER_DISTANCE,
  DRAG_TOUCH_DELAY,
  DRAG_TOUCH_TOLERANCE,
} from '@/lib/spacesConstants';
import { isImeComposing } from '@/lib/keyboard';
import type { ColumnActions } from '../hooks/useSpaceBoard';
import type { SpaceColumn } from '../types';
import { ColumnNameModal } from './ColumnNameModal';

function ColumnRow(props: {
  column: SpaceColumn;
  count: number;
  isAdmin: boolean;
  actions: ColumnActions;
}) {
  const { column, count, isAdmin, actions } = props;
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: column.id,
    disabled: !isAdmin,
  });
  const [name, setName] = useState(column.name);
  useEffect(() => setName(column.name), [column.name]);

  const saveName = async () => {
    const next = name.trim();
    if (!next || next === column.name) {
      setName(column.name);
      return;
    }
    if (!(await actions.rename(column.id, next))) {
      setName(column.name);
    }
  };

  const style: CSSProperties = {
    transform: transform ? `translate3d(0, ${Math.round(transform.y)}px, 0)` : undefined,
    transition,
  };
  const deleteReason = column.isDone
    ? 'Chọn cột Hoàn thành khác trước khi xoá'
    : count > 0
      ? 'Chuyển hết việc sang cột khác trước khi xoá'
      : '';

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`space-settings-col${isDragging ? ' is-dragging' : ''}`}
      data-column-id={column.id}
    >
      {isAdmin && (
        <button
          type="button"
          ref={setActivatorNodeRef}
          className="space-settings-col-handle"
          aria-label={`Kéo để sắp xếp cột ${column.name}`}
          {...attributes}
          {...listeners}
        >
          <HolderOutlined />
        </button>
      )}
      {isAdmin ? (
        <Input
          className="space-settings-col-name"
          maxLength={COLUMN_NAME_MAX}
          value={name}
          onChange={(event) => setName(event.target.value)}
          onPressEnter={(event) => {
            if (!isImeComposing(event)) event.currentTarget.blur();
          }}
          onBlur={() => void saveName()}
        />
      ) : (
        <span className="space-settings-col-label">{column.name}</span>
      )}
      <span className="space-settings-col-count">{count} việc</span>
      <Radio
        className="space-settings-col-done"
        checked={column.isDone}
        disabled={!isAdmin}
        onChange={() => void actions.setDone(column.id)}
      >
        Hoàn thành
      </Radio>
      {isAdmin && (
        <Tooltip title={deleteReason}>
          <Button
            type="text"
            danger
            className="space-settings-col-delete"
            aria-label={`Xoá cột ${column.name}`}
            icon={<DeleteOutlined />}
            disabled={Boolean(deleteReason)}
            onClick={() =>
              Modal.confirm({
                title: `Xoá cột "${column.name}"?`,
                okText: 'Xoá',
                okType: 'danger',
                cancelText: 'Hủy',
                onOk: () => actions.remove(column.id),
              })
            }
          />
        </Tooltip>
      )}
    </div>
  );
}

/** Board columns: drag the handle (or Space + arrows) to reorder, rename inline, pick the Done column. */
export function SettingsColumns(props: {
  columns: SpaceColumn[];
  counts: Record<string, number>;
  isAdmin: boolean;
  actions: ColumnActions;
}) {
  const { columns, actions } = props;
  const [order, setOrder] = useState(() => columns.map((column) => column.id));
  const [adding, setAdding] = useState(false);
  useEffect(() => setOrder(columns.map((column) => column.id)), [columns]);
  const byId = new Map(columns.map((column) => [column.id, column]));

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: DRAG_POINTER_DISTANCE } }),
    useSensor(TouchSensor, { activationConstraint: { delay: DRAG_TOUCH_DELAY, tolerance: DRAG_TOUCH_TOLERANCE } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) {
      return;
    }
    const next = arrayMove(order, order.indexOf(String(active.id)), order.indexOf(String(over.id)));
    setOrder(next);
    void actions.reorder(next).then((ok) => {
      if (!ok) setOrder(columns.map((column) => column.id));
    });
  };

  return (
    <div className="space-settings-list">
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={order} strategy={verticalListSortingStrategy}>
          {order.map((id) => {
            const column = byId.get(id);
            return column ? (
              <ColumnRow
                key={id}
                column={column}
                count={props.counts[id] ?? 0}
                isAdmin={props.isAdmin}
                actions={actions}
              />
            ) : null;
          })}
        </SortableContext>
      </DndContext>
      {props.isAdmin && (
        <Button icon={<PlusOutlined />} onClick={() => setAdding(true)}>
          Thêm cột
        </Button>
      )}
      <ColumnNameModal open={adding} title="Thêm cột" onClose={() => setAdding(false)} onSave={actions.add} />
    </div>
  );
}
