import type { ManagerVia } from "@/features/user-managers/types";

/** Manager select value: follow HRM */
export const MANAGER_CHOICE_HRM = "hrm";
/** Manager select value: no manager */
export const MANAGER_CHOICE_NONE = "none";

/** Vietnam time the server re-reads every manager from HRM (BE MANAGER_DAILY_SYNC_AT) */
export const MANAGER_DAILY_SYNC_LABEL = "05:30";

export const MANAGER_VIA_LABEL: Record<ManagerVia, string> = {
  team_leader: "Trưởng nhóm phụ trách",
  direct_manager: "Quản lý trực tiếp",
};

/** While a sync runs, ask for progress this often */
export const MANAGER_SYNC_POLL_MS = 2_000;
