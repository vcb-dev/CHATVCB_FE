import type { IssuePriority, SpaceKind, SpaceRole } from '@/features/spaces/types';

export const SPACE_KIND_LABEL: Record<SpaceKind, string> = {
  team: 'Team',
  project: 'Dự án',
};

export const SPACE_ROLE_LABEL: Record<SpaceRole, string> = {
  admin: 'Admin',
  member: 'Thành viên',
};

/** Sidebar groups, in this order. */
export const SPACE_KIND_ORDER: SpaceKind[] = ['team', 'project'];

export const PRIORITY_ORDER: IssuePriority[] = ['highest', 'high', 'medium', 'low', 'lowest'];

export const PRIORITY_LABEL: Record<IssuePriority, string> = {
  highest: 'Cao nhất',
  high: 'Cao',
  medium: 'Trung bình',
  low: 'Thấp',
  lowest: 'Thấp nhất',
};

/** Avatar colours of a space (tint + ink token pairs, so dark mode follows the theme). */
export const SPACE_COLORS: { bg: string; fg: string }[] = [
  { bg: 'var(--ui-primary-soft)', fg: 'var(--ui-primary-ink)' },
  { bg: 'var(--ui-tint-orange)', fg: 'var(--ui-ink-orange)' },
  { bg: 'var(--ui-tint-green)', fg: 'var(--ui-ink-green)' },
  { bg: 'var(--ui-tint-purple)', fg: 'var(--ui-ink-purple)' },
  { bg: 'var(--ui-tint-red)', fg: 'var(--ui-ink-red)' },
  { bg: 'var(--ui-warning-soft)', fg: 'var(--ui-ink-yellow)' },
];

/** Stable colour for a space key. */
export function spaceColor(key: string): { bg: string; fg: string } {
  let hash = 0;
  for (const char of key) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }
  return SPACE_COLORS[hash % SPACE_COLORS.length];
}

/** Mouse: drag starts after 5 px, so a plain click still opens the issue. */
export const DRAG_POINTER_DISTANCE = 5;
/** Touch: press and hold 200 ms (moving under 5 px) to drag; a quick swipe scrolls the board. */
export const DRAG_TOUCH_DELAY = 200;
export const DRAG_TOUCH_TOLERANCE = 5;

/** Per-device list of collapsed column ids (localStorage). */
export const COLLAPSED_COLUMNS_KEY = 'chatvcb.spaces.collapsed';

/** `?workspace=spaces&space=<id>&issue=<id>`: opened from a push notification or a shared link. */
export const SPACE_PARAM = 'space';
export const ISSUE_PARAM = 'issue';
/** Same query param and workspace id that useWorkspace reads (used by the service worker) */
export const WORKSPACE_PARAM = 'workspace';
export const SPACES_WORKSPACE = 'spaces';

/** Socket events of a space (same names as the BE's SPACE_EVENTS). */
export const SPACE_EVENTS = {
  issue: 'space.issue',
  issueRemoved: 'space.issue.removed',
  updated: 'space.updated',
  removed: 'space.removed',
  assigned: 'space.assigned',
} as const;

/** Space key rule, same as the BE (SPACE_KEY_PATTERN). */
export const SPACE_KEY_PATTERN = /^[A-Z][A-Z0-9]{1,9}$/;
export const SPACE_NAME_MAX = 80;
export const COLUMN_NAME_MAX = 50;
export const ISSUE_TITLE_MAX = 255;
export const ISSUE_DESCRIPTION_MAX = 10_000;
/** Member avatars shown in the board toolbar before "+N". */
export const TOOLBAR_AVATARS = 5;
