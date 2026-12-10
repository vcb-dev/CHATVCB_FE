// Pure board helpers (no runtime imports, so they run under `node --test` as-is).
import type { IssuePriority, SpaceColumn, SpaceIssue } from '../types';

/** Same spacing as the BE (RANK_STEP in CHATVCB_BE src/spaces/constants/spaces.constants.ts). */
const RANK_STEP = 1024;
const VN_TIME_ZONE = 'Asia/Ho_Chi_Minh';

export type BoardFilter = {
  text: string;
  assigneeIds: string[];
  unassigned: boolean;
  priorities: IssuePriority[];
  overdue: boolean;
  mine: boolean;
};

export const EMPTY_FILTER: BoardFilter = {
  text: '',
  assigneeIds: [],
  unassigned: false,
  priorities: [],
  overdue: false,
  mine: false,
};

export function filterActive(filter: BoardFilter): boolean {
  return Boolean(
    filter.text.trim() ||
      filter.assigneeIds.length ||
      filter.unassigned ||
      filter.priorities.length ||
      filter.overdue ||
      filter.mine,
  );
}

/** Past its due time and not in the Done column. */
export function isOverdue(issue: SpaceIssue, doneColumnId: string | undefined, now: number): boolean {
  return Boolean(issue.dueAt) && issue.columnId !== doneColumnId && Date.parse(issue.dueAt as string) < now;
}

/** Lowercase, no Vietnamese diacritics: "Đang làm" → "dang lam". */
function fold(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();
}

/**
 * Text matches title or key. Assignee chips and "Chưa giao" are OR-ed together;
 * every other group (priority, overdue, mine) is AND-ed.
 */
export function matchesFilter(
  issue: SpaceIssue,
  filter: BoardFilter,
  ctx: { userId: string; doneColumnId?: string; now: number },
): boolean {
  const text = fold(filter.text.trim());
  if (text && !fold(issue.title).includes(text) && !fold(issue.key).includes(text)) {
    return false;
  }
  if (filter.assigneeIds.length || filter.unassigned) {
    const byPerson = Boolean(issue.assignee && filter.assigneeIds.includes(issue.assignee.id));
    const byNobody = filter.unassigned && !issue.assignee;
    if (!byPerson && !byNobody) {
      return false;
    }
  }
  if (filter.priorities.length && !filter.priorities.includes(issue.priority)) {
    return false;
  }
  if (filter.overdue && !isOverdue(issue, ctx.doneColumnId, ctx.now)) {
    return false;
  }
  if (filter.mine && issue.assignee?.id !== ctx.userId) {
    return false;
  }
  return true;
}

function byRank(a: SpaceIssue, b: SpaceIssue): number {
  return a.rank - b.rank || a.id.localeCompare(b.id);
}

/** Issues of each column, top to bottom; every column has an entry. */
export function groupByColumn(issues: SpaceIssue[], columns: SpaceColumn[]): Record<string, SpaceIssue[]> {
  const grouped: Record<string, SpaceIssue[]> = {};
  for (const column of columns) {
    grouped[column.id] = [];
  }
  for (const issue of issues) {
    grouped[issue.columnId]?.push(issue);
  }
  for (const list of Object.values(grouped)) {
    list.sort(byRank);
  }
  return grouped;
}

/** Issues just above and below `issueId` in `list` (the target column as shown, after the drop). */
export function neighbors(list: SpaceIssue[], issueId: string): { prevId: string | null; nextId: string | null } {
  const index = list.findIndex((item) => item.id === issueId);
  return {
    prevId: index > 0 ? list[index - 1].id : null,
    nextId: index >= 0 && index < list.length - 1 ? list[index + 1].id : null,
  };
}

/** Optimistic rank, same rule as the server's rankBetween; the server's answer replaces it. */
export function localRank(prev: SpaceIssue | undefined, next: SpaceIssue | undefined): number {
  if (!prev && !next) {
    return RANK_STEP;
  }
  if (!prev) {
    return (next as SpaceIssue).rank - RANK_STEP;
  }
  if (!next) {
    return prev.rank + RANK_STEP;
  }
  if (prev.rank >= next.rank) {
    return prev.rank + RANK_STEP / 2 ** 20;
  }
  return (prev.rank + next.rank) / 2;
}

/** Board after moving `issueId` into `columnId` between `prevId` and `nextId` (optimistic update). */
export function applyMove(
  issues: SpaceIssue[],
  issueId: string,
  columnId: string,
  prevId: string | null,
  nextId: string | null,
): SpaceIssue[] {
  const prev = issues.find((item) => item.id === prevId && item.columnId === columnId);
  const next = issues.find((item) => item.id === nextId && item.columnId === columnId);
  const rank = localRank(prev, next);
  return issues.map((item) => (item.id === issueId ? { ...item, columnId, rank } : item));
}

/**
 * Cache update for one issue from the server or a socket event: replace by id, or append.
 * An older copy never replaces a newer one (a late HTTP reply arriving after the socket echo).
 */
export function upsertIssue(list: SpaceIssue[] | undefined, issue: SpaceIssue): SpaceIssue[] {
  const current = list ?? [];
  const existing = current.find((item) => item.id === issue.id);
  if (!existing) {
    return [...current, issue];
  }
  if (Date.parse(existing.updatedAt) > Date.parse(issue.updatedAt)) {
    return current;
  }
  return current.map((item) => (item.id === issue.id ? issue : item));
}

/** Undo an optimistic change of one issue: put back its copy from `before`, keep everything else as it is now. */
export function revertIssue(current: SpaceIssue[], before: SpaceIssue[], issueId: string): SpaceIssue[] {
  const previous = before.find((item) => item.id === issueId);
  const rest = current.filter((item) => item.id !== issueId);
  return previous ? [...rest, previous] : rest;
}

export function removeIssue(list: SpaceIssue[] | undefined, issueId: string): SpaceIssue[] {
  return (list ?? []).filter((item) => item.id !== issueId);
}

/** Due date as shown on a card: 25/12/2026 (Vietnam time). */
export function dueLabel(iso: string): string {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: VN_TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(iso));
}

/** Value for <input type="date">: YYYY-MM-DD in Vietnam time, '' when there is no due date. */
export function toDateInput(iso: string | null): string {
  if (!iso) {
    return '';
  }
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: VN_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(iso));
}
