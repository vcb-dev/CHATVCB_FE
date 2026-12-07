import { P, can } from "@/lib/access";
import type { User } from "@/types";
import { Alert, Result, Spin, message } from "antd";
import { useMemo, useState } from "react";
import {
  EmployeeCreateModal,
  type EmployeeCreateValues,
} from "./components/EmployeeCreateModal";
import { EmployeeDetailView } from "./EmployeeDetailView";
import { EmployeeListView } from "./EmployeeListView";
import {
  useCreateEmployeeMutation,
  useUpdateEmployeeMutation,
} from "./hooks/useEmployeeMutations";
import { useEmployeesQuery } from "./hooks/useEmployeesQuery";
import type { EmployeeProfile } from "./types";
import {
  useManagerSyncQuery,
  useUpdateUserManagerMutation,
  useUserManagersQuery,
} from "@/features/user-managers/hooks/useUserManagers";
import { managerInputOf } from "@/features/user-managers/utils/managerChoice";
import { MANAGER_CHOICE_HRM } from "@/lib/userManagerConstants";
import { ModuleLayout } from "@/components/ModuleLayout";
import { PageHeader } from "@/components/PageHeader";

interface HrPageProps {
  user: User;
}

export function HrPage({ user }: HrPageProps) {
  const canRead = can(user, P.employees.read);
  const { data: employees = [], isPending, error } = useEmployeesQuery(canRead);
  const createEmployee = useCreateEmployeeMutation();
  const updateEmployee = useUpdateEmployeeMutation();
  const { data: managerLinks } = useUserManagersQuery(canRead);
  const hrmEnabled = useManagerSyncQuery(canRead).data?.hrmEnabled === true;
  const updateManager = useUpdateUserManagerMutation();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  // Remounting the list with a new key clears its filters and searches the given text
  const [listPreset, setListPreset] = useState({ key: 0, query: "" });

  const canCreate = can(user, P.employees.create);
  const canUpdate = can(user, P.employees.update);
  const canReadSensitive = can(user, P.employees.readSensitive);
  const canUpdateSensitive = can(user, P.employees.updateSensitive);
  const canExport = can(user, P.employees.read);
  const canAssignRole = can(user, P.users.assignRole);

  const selected = useMemo(
    () => employees.find((item) => item.id === selectedId),
    [employees, selectedId],
  );
  const linkOf = useMemo(
    () => new Map((managerLinks ?? []).map((l) => [l.userId, l])),
    [managerLinks],
  );

  async function handleSave(patch: Partial<EmployeeProfile> & { id: string }) {
    if (!canUpdate) return;
    await updateEmployee.mutateAsync(patch);
  }

  /**
   * Show the person just added: back to the list, filters cleared, searching their email.
   * The manager is saved afterwards (reading HRM takes a few seconds); a failure only warns, the account exists.
   */
  async function handleCreate({ manager, ...values }: EmployeeCreateValues) {
    const created = await createEmployee.mutateAsync(values);
    setCreateOpen(false);
    setSelectedId(null);
    setListPreset((prev) => ({ key: prev.key + 1, query: created.email }));
    const fromHrm = manager === MANAGER_CHOICE_HRM;
    // A new person with no saved manager already follows HRM: nothing to read until HRM is connected
    if (fromHrm && !hrmEnabled) return;
    updateManager
      .mutateAsync({ userId: created.id, input: managerInputOf(manager) })
      .catch((err: Error) => {
        message.warning(
          fromHrm
            ? `Đã thêm ${created.email} nhưng chưa đọc được người quản lý từ HRM: ${err.message}`
            : `Đã thêm ${created.email} nhưng chưa lưu được người quản lý: ${err.message}. Mở hồ sơ để đặt lại.`,
        );
      });
  }

  const createModal = (
    <EmployeeCreateModal
      open={createOpen}
      confirmLoading={createEmployee.isPending}
      canAssignRole={canAssignRole}
      hrmEnabled={hrmEnabled}
      onClose={() => setCreateOpen(false)}
      onSubmit={handleCreate}
    />
  );

  const header = <PageHeader title="Nhân sự" />;

  if (!canRead) {
    return (
      <ModuleLayout header={header}>
        <Result
          status="403"
          title="Không có quyền xem nhân sự"
          subTitle="Cần quyền Xem hồ sơ nhân viên"
        />
      </ModuleLayout>
    );
  }

  if (error) {
    return (
      <ModuleLayout header={header}>
        <Alert
          type="error"
          showIcon
          message="Không tải được danh sách nhân sự"
          description={
            error instanceof Error ? error.message : "Lỗi không xác định"
          }
        />
      </ModuleLayout>
    );
  }

  if (isPending && !employees.length) {
    return (
      <ModuleLayout header={header}>
        <Spin size="large" style={{ display: "block", margin: "48px auto" }} />
      </ModuleLayout>
    );
  }

  if (selected) {
    return (
      <>
        <EmployeeDetailView
          profile={selected}
          currentUserId={user.id}
          managerLink={linkOf.get(selected.id)}
          hrmEnabled={hrmEnabled}
          canUpdate={canUpdate}
          canReadSensitive={canReadSensitive}
          canUpdateSensitive={canUpdateSensitive}
          saveLoading={updateEmployee.isPending}
          onBack={() => setSelectedId(null)}
          onSave={handleSave}
        />
        {createModal}
      </>
    );
  }

  return (
    <>
      <EmployeeListView
        key={listPreset.key}
        initialQuery={listPreset.query}
        employees={employees}
        managerLinks={linkOf}
        canSyncManagers={canUpdate}
        canImportEmployees={canCreate}
        canCreate={canCreate}
        canExport={canExport}
        onOpen={setSelectedId}
        onCreate={() => setCreateOpen(true)}
      />
      {createModal}
    </>
  );
}
