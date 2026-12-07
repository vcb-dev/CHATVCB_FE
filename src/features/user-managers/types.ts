export type ManagerSource = "hrm" | "manual";
export type ManagerVia = "team_leader" | "direct_manager";

/** A person's manager. A person with no link was never read from HRM. */
export interface UserManagerLink {
  userId: string;
  /** null = no manager (not found on HRM, or set to none) */
  manager: { id: string; name: string; email: string; isActive: boolean } | null;
  source: ManagerSource;
  /** Where the HRM manager came from; null when manual or not found */
  via: ManagerVia | null;
  /** Why no manager was found, or why the team leader was skipped */
  note: string | null;
  syncedAt: string | null;
  updatedAt: string;
}

export interface ManagerSyncStatus {
  running: boolean;
  trigger: "manual" | "daily" | null;
  startedAt: string | null;
  finishedAt: string | null;
  total: number;
  done: number;
  changed: number;
  failed: number;
  error: string | null;
  /** HRM_API_URL and HRM_API_KEY set on the server */
  hrmEnabled: boolean;
}

export interface UserManagerInput {
  source: ManagerSource;
  /** Manual only. null = no manager */
  managerId?: string | null;
}
