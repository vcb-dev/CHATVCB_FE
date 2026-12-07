import { api } from "@/api/client";
import type { UserManagerInput } from "../types";

export const fetchUserManagers = () => api.userManagers();
export const fetchManagerSyncStatus = () => api.managerSyncStatus();
export const startManagerSync = () => api.startManagerSync();
export const updateUserManager = (userId: string, input: UserManagerInput) =>
  api.updateUserManager(userId, input);
