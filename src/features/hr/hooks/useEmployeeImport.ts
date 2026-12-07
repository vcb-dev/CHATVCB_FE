import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { adminKeys } from "@/features/admin/queries/adminKeys";
import { departmentKeys } from "@/features/departments/queries/departmentKeys";
import { userManagerKeys } from "@/features/user-managers/queries/userManagerKeys";
import { employeeKeys } from "../queries/employeeKeys";
import {
  fetchEmployeeImportPreview,
  importEmployeesFromHrm,
} from "../services/employeesApi";

/** HRM import preview; read again each time the dialog opens (nothing is cached between openings) */
export function useEmployeeImportPreviewQuery(enabled: boolean) {
  return useQuery({
    queryKey: employeeKeys.importPreview(),
    queryFn: fetchEmployeeImportPreview,
    enabled,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
}

/** Callers show the result; afterwards every list that shows people or departments is reloaded */
export function useImportEmployeesMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: importEmployeesFromHrm,
    onSuccess: () => {
      for (const queryKey of [
        employeeKeys.all,
        departmentKeys.all,
        adminKeys.users(),
        userManagerKeys.all,
      ]) {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
  });
}
