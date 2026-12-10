import { useSortable } from '@dnd-kit/sortable';
import type { CSSProperties } from 'react';
import type { SpaceIssue } from '../types';
import { IssueCard } from './IssueCard';

/** Draggable card in a column. A click without movement opens the issue (sensors need 5 px / 200 ms first). */
export function SortableIssueCard(props: { issue: SpaceIssue; overdue: boolean; onOpen: (issueId: string) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: props.issue.id });
  const style: CSSProperties = {
    transform: transform ? `translate3d(${Math.round(transform.x)}px, ${Math.round(transform.y)}px, 0)` : undefined,
    transition,
  };
  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`space-card${isDragging ? ' is-placeholder' : ''}`}
      data-issue-id={props.issue.id}
      aria-label={`${props.issue.key} ${props.issue.title}`}
      {...attributes}
      {...listeners}
      onKeyDown={(event) => {
        listeners?.onKeyDown?.(event);
        // Space starts a keyboard drag; Enter opens the issue (unless it ends a drag in progress)
        if (event.key === 'Enter' && !isDragging) {
          // Without this the same Enter "presses" the modal's close button that just got focus
          event.preventDefault();
          props.onOpen(props.issue.id);
        }
      }}
      onClick={() => props.onOpen(props.issue.id)}
    >
      <IssueCard issue={props.issue} overdue={props.overdue} />
    </div>
  );
}
