import { Divider, Form, Input, Modal, Select, Typography } from "antd";
import { useEffect } from "react";
import { useForm, useWatch, type Control } from "react-hook-form";
import { FormField } from "@/components/FormField";
import { useRolesQuery } from "@/features/admin/hooks/useAdminQueries";
import { useDepartmentsQuery } from "@/features/departments/hooks/useDepartmentsQuery";
import {
  departmentSelectOptions,
  groupSelectOptionsForDepartment,
} from "@/features/departments/utils/departmentSelect";
import { ManagerSelect } from "@/features/user-managers/components/ManagerSelect";
import { managerHint } from "@/features/user-managers/utils/managerChoice";
import { CONTRACT_TYPE_OPTIONS, EMAIL_PATTERN } from "@/lib/hrConstants";
import { MANAGER_CHOICE_HRM } from "@/lib/userManagerConstants";

export type EmployeeCreateValues = {
  fullName: string;
  email: string;
  roleIds?: string[];
  department?: string;
  departmentGroup?: string;
  contractType?: string;
  startDate?: string;
  /** Manager select value: "hrm", "none" or an account id */
  manager: string;
};

interface EmployeeCreateModalProps {
  open: boolean;
  confirmLoading: boolean;
  /** Only people allowed to assign roles see the role field */
  canAssignRole: boolean;
  /** HRM connected on the server (otherwise "Theo HRM" waits for the first sync) */
  hrmEnabled: boolean;
  onClose: () => void;
  onSubmit: (values: EmployeeCreateValues) => Promise<void>;
}

/**
 * Add an employee: the account is created for this email and the person signs in with the
 * Google account of that email (no password to hand out).
 */
export function EmployeeCreateModal({
  open,
  confirmLoading,
  canAssignRole,
  hrmEnabled,
  onClose,
  onSubmit,
}: EmployeeCreateModalProps) {
  const { control, handleSubmit, reset, setValue } =
    useForm<EmployeeCreateValues>({ mode: "onChange" });
  const department = useWatch({ control, name: "department" });
  const manager = useWatch({ control, name: "manager" });
  const departments = useDepartmentsQuery();

  useEffect(() => {
    if (open) reset({ manager: MANAGER_CHOICE_HRM });
  }, [open, reset]);

  const groupOptions = groupSelectOptionsForDepartment(
    departments.data ?? [],
    department ?? "",
  );

  return (
    <Modal
      title="Thêm nhân viên"
      open={open}
      confirmLoading={confirmLoading}
      onCancel={onClose}
      onOk={() => void handleSubmit(onSubmit)()}
      okText="Thêm"
      cancelText="Hủy"
      destroyOnHidden
    >
      <Typography.Paragraph type="secondary">
        Nhân viên đăng nhập bằng tài khoản Google đúng email bên dưới.
      </Typography.Paragraph>
      <Form layout="vertical">
        <Divider titlePlacement="start" plain>
          Tài khoản
        </Divider>
        <FormField
          control={control}
          name="fullName"
          label="Họ tên"
          rules={{ required: "Nhập họ tên" }}
        >
          <Input />
        </FormField>
        <FormField
          control={control}
          name="email"
          label="Email đăng nhập"
          extra="Email Google của nhân viên. Không cần mật khẩu."
          rules={{
            required: "Nhập email đăng nhập",
            pattern: { value: EMAIL_PATTERN, message: "Email không hợp lệ" },
          }}
        >
          <Input
            type="email"
            inputMode="email"
            placeholder="ten@gmail.com"
            autoComplete="off"
            spellCheck={false}
            maxLength={254}
          />
        </FormField>
        {canAssignRole ? <RoleField control={control} /> : null}

        <Divider titlePlacement="start" plain>
          Công việc
        </Divider>
        <FormField control={control} name="department" label="Phòng ban">
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            placeholder="Chưa gán phòng ban"
            loading={departments.isPending}
            options={departmentSelectOptions(departments.data ?? [])}
            onChange={() => setValue("departmentGroup", undefined)}
          />
        </FormField>
        <FormField control={control} name="departmentGroup" label="Nhóm">
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            disabled={!department}
            placeholder={department ? "Không thuộc nhóm nào" : "Chọn phòng ban trước"}
            options={groupOptions}
          />
        </FormField>
        <FormField control={control} name="contractType" label="Loại hợp đồng">
          <Select allowClear options={CONTRACT_TYPE_OPTIONS} />
        </FormField>
        <FormField control={control} name="startDate" label="Ngày bắt đầu làm việc">
          <Input />
        </FormField>
        <FormField
          control={control}
          name="manager"
          label="Người quản lý"
          extra={managerHint({
            choice: manager ?? MANAGER_CHOICE_HRM,
            link: undefined,
            hrmEnabled,
            isNew: true,
          })}
        >
          <ManagerSelect />
        </FormField>
      </Form>
    </Modal>
  );
}

/** Separate component so the roles list is only fetched for people who may assign roles */
function RoleField({ control }: { control: Control<EmployeeCreateValues> }) {
  const roles = useRolesQuery();
  return (
    <FormField control={control} name="roleIds" label="Vai trò">
      <Select
        mode="multiple"
        loading={roles.isPending}
        options={(roles.data ?? []).map((role) => ({
          value: role.id,
          label: role.name,
        }))}
        placeholder="Mặc định: Nhân viên"
      />
    </FormField>
  );
}
