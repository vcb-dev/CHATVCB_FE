import { useQuery } from "@tanstack/react-query";
import { Form, Input, Modal, Select, Spin } from "antd";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { FormField } from "@/components/FormField";
import { adminKeys } from "../queries/adminKeys";
import { fetchUserAccess } from "../services/adminApi";
import type { AdminRole, AdminUser, PermissionGroup } from "../types";
import { permissionsFromRoles } from "../userPermissionPersonalization";
import { PermissionMatrix } from "./PermissionMatrix";

interface UserEditModalProps {
  open: boolean;
  user: AdminUser | null;
  roles: AdminRole[];
  groups: PermissionGroup[];
  canAssignRole: boolean;
  confirmLoading: boolean;
  onClose: () => void;
  onSubmit: (values: {
    name: string;
    email: string;
    team: string;
    roleIds: string[];
    effectivePermissions: string[];
  }) => Promise<void>;
}

export function UserEditModal({
  open,
  user,
  roles,
  groups,
  canAssignRole,
  confirmLoading,
  onClose,
  onSubmit,
}: UserEditModalProps) {
  const { control, handleSubmit, reset } = useForm<{
    name: string;
    email: string;
    team: string;
  }>({ mode: "onChange" });
  const [roleIds, setRoleIds] = useState<string[]>([]);
  const [checked, setChecked] = useState<string[]>([]);

  const id = user?.id ?? "";
  const { data: access, isPending: accessLoading } = useQuery({
    queryKey: adminKeys.access(id),
    queryFn: () => fetchUserAccess(id),
    enabled: open && Boolean(id),
  });

  useEffect(() => {
    if (!open || !user) return;
    reset({ name: user.name, email: user.email, team: user.team });
  }, [open, user, reset]);

  useEffect(() => {
    if (!open || !access) return;
    setRoleIds(access.roles.map((role) => role.id));
    setChecked(access.effective);
  }, [open, access]);

  useEffect(() => {
    if (!open) {
      setRoleIds([]);
      setChecked([]);
    }
  }, [open]);

  function onRoleChange(next: string[]) {
    setRoleIds(next);
    setChecked(permissionsFromRoles(next, roles, groups));
  }

  function save() {
    void handleSubmit((values) =>
      onSubmit({
        ...values,
        roleIds,
        effectivePermissions: checked,
      }),
    )();
  }

  const roleLabels = roleIds
    .map((rid) => roles.find((r) => r.id === rid)?.name)
    .filter(Boolean);

  return (
    <Modal
      title={user ? `Sửa tài khoản — ${user.name}` : "Sửa tài khoản"}
      open={open}
      width={720}
      confirmLoading={confirmLoading}
      onCancel={onClose}
      onOk={save}
      destroyOnHidden
    >
      <Spin spinning={accessLoading && canAssignRole}>
        <Form layout="vertical">
          <FormField
            control={control}
            name="name"
            label="Họ tên"
            rules={{ required: "Nhập họ tên" }}
          >
            <Input />
          </FormField>
          <FormField control={control} name="team" label="Team">
            <Input />
          </FormField>
          <FormField
            control={control}
            name="email"
            label="Email Google (dùng để đăng nhập)"
            rules={{ required: "Nhập email" }}
          >
            <Input autoComplete="off" spellCheck={false} />
          </FormField>
        </Form>

        {canAssignRole ? (
          <>
            <Form.Item label="Role" style={{ marginBottom: 8 }}>
              <Select
                mode="multiple"
                style={{ width: "100%" }}
                value={roleIds}
                options={roles.map((role) => ({
                  value: role.id,
                  label: role.name,
                }))}
                onChange={onRoleChange}
              />
            </Form.Item>
            <p style={{ margin: "0 0 12px", fontSize: 13, color: "var(--ui-text-3)" }}>
              Quyền theo role
              {roleLabels.length ? ` (${roleLabels.join(", ")})` : ""} — tick
              thêm hoặc bỏ tick để cá nhân hoá tài khoản.
            </p>
            <PermissionMatrix
              groups={groups}
              value={checked}
              onChange={setChecked}
            />
          </>
        ) : null}
      </Spin>
    </Modal>
  );
}
