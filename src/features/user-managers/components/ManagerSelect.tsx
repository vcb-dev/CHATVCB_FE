import { Select } from "antd";
import { useMemo } from "react";
import { useAdminUsersQuery } from "@/features/admin/hooks/useAdminQueries";
import {
  MANAGER_CHOICE_HRM,
  MANAGER_CHOICE_NONE,
} from "@/lib/userManagerConstants";

interface ManagerSelectProps {
  value?: string;
  onChange?: (value: string) => void;
  /** The person being edited: cannot be their own manager */
  personId?: string;
  /** Saved manager: still listed when that account is inactive, so the select shows a name */
  savedManagerId?: string;
  disabled?: boolean;
}

/** "Theo HRM", "Không có người quản lý", or any active account. */
export function ManagerSelect({
  value,
  onChange,
  personId,
  savedManagerId,
  disabled,
}: ManagerSelectProps) {
  const users = useAdminUsersQuery();
  const options = useMemo(() => {
    const people = (users.data ?? [])
      .filter(
        (u) => u.id !== personId && (u.isActive || u.id === savedManagerId),
      )
      .sort((a, b) => a.name.localeCompare(b.name, "vi"))
      .map((u) => ({
        value: u.id,
        label: u.isActive ? u.name : `${u.name} (ngừng hoạt động)`,
      }));
    return [
      { value: MANAGER_CHOICE_HRM, label: "Theo HRM (tự động)" },
      { value: MANAGER_CHOICE_NONE, label: "Không có người quản lý" },
      ...people,
    ];
  }, [users.data, personId, savedManagerId]);

  return (
    <Select
      value={value}
      onChange={onChange}
      disabled={disabled}
      showSearch
      optionFilterProp="label"
      loading={users.isPending}
      options={options}
    />
  );
}
