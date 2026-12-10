// Types of the Spaces workspace (Jira-style boards). Field names match CHATVCB_BE src/spaces/interfaces/space.interfaces.ts.

export type SpaceKind = 'team' | 'project';
export type SpaceRole = 'admin' | 'member';
export type IssuePriority = 'highest' | 'high' | 'medium' | 'low' | 'lowest';

export type SpaceUser = {
  id: string;
  name: string;
  avatarUrl: string;
};

export type SpaceSummary = {
  id: string;
  kind: SpaceKind;
  key: string;
  name: string;
  myRole: SpaceRole;
  memberCount: number;
};

export type SpaceColumn = {
  id: string;
  name: string;
  position: number;
  isDone: boolean;
};

/** `isActive` false = deactivated account: still a member, cannot be given issues */
export type SpaceMember = SpaceUser & { role: SpaceRole; isActive: boolean };

export type SpaceDetail = SpaceSummary & {
  columns: SpaceColumn[];
  members: SpaceMember[];
  createdAt: string;
};

export type SpaceIssue = {
  id: string;
  spaceId: string;
  number: number;
  /** Space key + number, e.g. VCB-104 */
  key: string;
  title: string;
  description: string;
  columnId: string;
  rank: number;
  priority: IssuePriority;
  dueAt: string | null;
  assignee: SpaceUser | null;
  reporter: SpaceUser;
  createdAt: string;
  updatedAt: string;
};

export type SpaceDepartment = {
  id: string;
  name: string;
  memberCount: number;
};

export type SpaceInput = { kind: SpaceKind; key: string; name: string };

export type SpaceIssueInput = {
  title: string;
  columnId?: string;
  assigneeId?: string;
  priority?: IssuePriority;
  /** YYYY-MM-DD */
  dueDate?: string;
  description?: string;
};

export type SpaceIssuePatch = {
  title?: string;
  description?: string;
  /** null = unassign */
  assigneeId?: string | null;
  priority?: IssuePriority;
  /** YYYY-MM-DD, null = clear */
  dueDate?: string | null;
  columnId?: string;
};

export type SpaceMoveInput = { columnId: string; prevId: string | null; nextId: string | null };

/** Space (and optionally an issue) to open, from a toast, a push notification or `?space=&issue=`. */
export type SpaceTarget = { spaceId: string; issueId?: string };

export type SpaceIssueEvent = { spaceId: string; issue: SpaceIssue };
export type SpaceIssueRemovedEvent = { spaceId: string; issueId: string };
export type SpaceRefEvent = { spaceId: string };
/** Sent when a space is deleted (to all its members) or when someone is removed / leaves (to that person). */
export type SpaceRemovedEvent = { spaceId: string; name: string; reason: 'deleted' | 'removed'; actorId: string };
export type SpaceAssignedEvent = { spaceId: string; issue: SpaceIssue; actorName: string };
