import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { message } from "antd";
import { MANAGER_SYNC_POLL_MS } from "@/lib/userManagerConstants";
import { userManagerKeys } from "../queries/userManagerKeys";
import {
  fetchManagerSyncStatus,
  fetchUserManagers,
  startManagerSync,
  updateUserManager,
} from "../services/userManagersApi";
import type { ManagerSyncStatus, UserManagerInput } from "../types";

export function useUserManagersQuery(enabled: boolean) {
  return useQuery({
    queryKey: userManagerKeys.list(),
    queryFn: fetchUserManagers,
    enabled,
  });
}

/** Callers show the error themselves (it depends on what was being saved) */
export function useUpdateUserManagerMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, input }: { userId: string; input: UserManagerInput }) =>
      updateUserManager(userId, input),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: userManagerKeys.list() }),
  });
}

/** HRM sync progress (and whether HRM is connected); asks again every 2 s while running, reloads the list when done */
export function useManagerSyncQuery(enabled: boolean) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: userManagerKeys.sync(),
    queryFn: async () => {
      const status = await fetchManagerSyncStatus();
      const before = queryClient.getQueryData<ManagerSyncStatus>(
        userManagerKeys.sync(),
      );
      if (before?.running && !status.running) {
        void queryClient.invalidateQueries({ queryKey: userManagerKeys.list() });
        if (status.error) message.error(status.error);
        else {
          message.success(
            `Đã đọc người quản lý của ${status.done} nhân sự, ${status.changed} người đổi.`,
          );
        }
      }
      return status;
    },
    enabled,
    refetchInterval: (q) =>
      q.state.data?.running ? MANAGER_SYNC_POLL_MS : false,
  });
}

export function useStartManagerSyncMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: startManagerSync,
    onSuccess: (status) =>
      queryClient.setQueryData(userManagerKeys.sync(), status),
    onError: (err: Error) => message.error(err.message),
  });
}
