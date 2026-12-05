import { api } from "@/api/client";
import type { EmployeeProfile } from "../types";

export const fetchEmployees = () => api.employees();
export const createEmployee = (
  body: Partial<EmployeeProfile> & { roleIds?: string[] },
) => api.createEmployee(body);
export const updateEmployee = (id: string, body: Partial<EmployeeProfile>) =>
  api.updateEmployee(id, body);
export const uploadCitizenId = (
  id: string,
  side: "front" | "back",
  file: File,
) => api.uploadCitizenId(id, side, file);
export const fetchEmployeeImportPreview = () => api.employeeImportPreview();
export const importEmployeesFromHrm = (hrmIds: string[]) =>
  api.importEmployees(hrmIds);
