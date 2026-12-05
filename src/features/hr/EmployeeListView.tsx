import { UserAvatar } from "@/components/UserAvatar";
import { ExportOutlined, UserAddOutlined } from "@ant-design/icons";
import {
  Button,
  Input,
  message,
  Select,
  Table,
  Tag,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import { useMemo, useState } from "react";
import { useDepartmentsQuery } from "@/features/departments/hooks/useDepartmentsQuery";
import { EmployeeImportButton } from "./components/EmployeeImportButton";
import { ManagerCell } from "@/features/user-managers/components/ManagerCell";
import { ManagerSyncButton } from "@/features/user-managers/components/ManagerSyncButton";
import type { UserManagerLink } from "@/features/user-managers/types";
import { DEPARTMENT_FILTER_UNASSIGNED } from "@/lib/hrConstants";
import type { EmployeeProfile } from "./types";
import { ModuleLayout } from "@/components/ModuleLayout";
import { PageHeader } from "@/components/PageHeader";
import { ContentCard } from "@/components/ContentCard";

interface Props {
  employees: EmployeeProfile[];
  /** Manager of each person, by user id */
  managerLinks: Map<string, UserManagerLink>;
  /** Show the "read managers from HRM" button */
  canSyncManagers?: boolean;
  /** Show the "create accounts from HRM" button */
  canImportEmployees?: boolean;
  canCreate?: boolean;
  onOpen: (id: string) => void;
  onCreate?: () => void;
  canExport?: boolean;
  /** Search text to start with, e.g. the email of someone just added */
  initialQuery?: string;
}

type AccountFilter = "active" | "inactive";

export function EmployeeListView({
  employees,
  managerLinks,
  canSyncManagers,
  canImportEmployees,
  canCreate,
  onOpen,
  onCreate,
  canExport,
  initialQuery = "",
}: Props) {
  const { data: orgDepartments = [] } = useDepartmentsQuery();
  const [query, setQuery] = useState(initialQuery);
  const [department, setDepartment] = useState<string | null>(null);
  const [account, setAccount] = useState<AccountFilter | null>(null);
  const [contract, setContract] = useState<string | null>(null);
  const [employmentStatus, setEmploymentStatus] = useState<string | null>(null);

  const departmentOptions = useMemo(
    () => [
      ...orgDepartments.map((d) => ({ value: d.name, label: d.name })),
      { value: DEPARTMENT_FILTER_UNASSIGNED, label: "Chưa gán phòng ban" },
    ],
    [orgDepartments],
  );
  const contracts = useMemo(
    () => [...new Set(employees.map((e) => e.contractType))].sort(),
    [employees],
  );
  const employmentStatuses = useMemo(
    () => [...new Set(employees.map((e) => e.employmentStatus))].sort(),
    [employees],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return employees.filter((item) => {
      if (department === DEPARTMENT_FILTER_UNASSIGNED) {
        if (item.department) return false;
      } else if (department && item.department !== department) {
        return false;
      }
      if (account && item.isActive !== (account === "active")) return false;
      if (contract && item.contractType !== contract) return false;
      if (employmentStatus && item.employmentStatus !== employmentStatus)
        return false;
      if (!q) return true;
      return (
        item.fullName.toLowerCase().includes(q) ||
        item.employeeCode.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q) ||
        item.phone.includes(q)
      );
    });
  }, [employees, query, department, account, contract, employmentStatus]);

  const stats = useMemo(
    () => ({
      total: employees.length,
      official: employees.filter((e) => e.contractType.includes("Chính thức")).length,
      probation: employees.filter((e) => e.contractType.includes("Thử việc")).length,
      resigned: employees.filter((e) => e.employmentStatus === "Nghỉ việc").length,
    }),
    [employees],
  );

  const columns: ColumnsType<EmployeeProfile> = [
    {
      title: "Nhân viên",
      key: "name",
      render: (_, row) => (
        <div className="hr-table-name">
          <UserAvatar
            size={40}
            src={row.avatarUrl}
            name={row.fullName}
            stopPropagation
            style={{ color: "#fff", fontWeight: 700 }}
          />
          <button
            type="button"
            className="hr-table-name-btn"
            onClick={(e) => {
              e.stopPropagation();
              onOpen(row.id);
            }}
          >
            <strong>
              {row.fullName}
              {!row.isActive ? (
                <Tag style={{ marginInlineStart: 8 }}>Ngừng hoạt động</Tag>
              ) : null}
            </strong>
            <small>{row.email}</small>
          </button>
        </div>
      ),
    },
    {
      title: "Mã NV",
      dataIndex: "employeeCode",
      width: 130,
      render: (code: string) => <code className="hr-code">{code}</code>,
    },
    {
      title: "Phòng ban",
      dataIndex: "department",
      ellipsis: true,
      render: (name: string) =>
        name || <Tag color="gold">Chưa gán</Tag>,
    },
    {
      title: "Vị trí",
      dataIndex: "jobTitle",
      ellipsis: true,
    },
    {
      title: "Người quản lý",
      key: "manager",
      width: 170,
      render: (_, row) => <ManagerCell link={managerLinks.get(row.id)} />,
    },
    {
      title: "Vào làm",
      dataIndex: "startDate",
      width: 110,
    },
    {
      title: "Tình trạng làm việc",
      dataIndex: "employmentStatus",
      width: 140,
      ellipsis: true,
      render: (status: string) => {
        switch (status) {
          case "Đang làm việc":
            return <Tag color="green">Đang làm việc</Tag>;
          case "Nghỉ việc":
            return <Tag color="red">Nghỉ việc</Tag>;
          case "Điều chuyển":
            return <Tag color="blue">Điều chuyển</Tag>;
        }
        return <Tag color="gray">{status}</Tag>;
      },
    },
  ];

  const pageHeader = (
    <PageHeader
      title="Nhân sự"
      meta={
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <Tag color="default">Tổng: {stats.total}</Tag>
          <Tag color="blue">Chính thức: {stats.official}</Tag>
          <Tag color="orange">Thử việc: {stats.probation}</Tag>
          <Tag color="red">Nghỉ việc: {stats.resigned}</Tag>
        </div>
      }
      actions={
        <>
          <Button
            disabled={!canExport}
            icon={<ExportOutlined />}
            onClick={() => message.info("Export sẽ kết nối API sau.")}
          >
            Xuất file
          </Button>
          {canSyncManagers ? <ManagerSyncButton /> : null}
          {canImportEmployees ? <EmployeeImportButton /> : null}
          {canCreate && onCreate ? (
            <Button type="primary" icon={<UserAddOutlined />} onClick={onCreate}>
              Thêm nhân viên
            </Button>
          ) : null}
        </>
      }
    >
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", width: "100%" }}>
        <Input.Search
          allowClear
          placeholder="Tìm mã NV, họ tên, email, SĐT…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ width: 260 }}
        />
        <Select
          allowClear
          placeholder="Phòng ban"
          style={{ minWidth: 150 }}
          value={department}
          onChange={setDepartment}
          options={departmentOptions}
        />
        <Select
          allowClear
          placeholder="Loại HĐ"
          style={{ minWidth: 140 }}
          value={contract}
          onChange={setContract}
          options={contracts.map((c) => ({ value: c, label: c }))}
        />
        <Select
          allowClear
          placeholder="Tình trạng làm việc"
          style={{ minWidth: 170 }}
          value={employmentStatus}
          onChange={setEmploymentStatus}
          options={employmentStatuses.map((c) => ({ value: c, label: c }))}
        />
        <Select
          allowClear
          placeholder="Trạng thái tài khoản"
          style={{ minWidth: 170 }}
          value={account}
          onChange={setAccount}
          options={[
            { value: "active", label: "Đang hoạt động" },
            { value: "inactive", label: "Ngừng hoạt động" },
          ]}
        />
      </div>
    </PageHeader>
  );

  return (
    <ModuleLayout header={pageHeader}>
      <ContentCard>
        <Table
          rowKey="id"
          columns={columns}
          dataSource={filtered}
          childrenColumnName="__rowTree"
          pagination={{ pageSize: 8, showSizeChanger: false }}
          onRow={(row) => ({
            onClick: () => onOpen(row.id),
            className: "hr-table-row",
            style: row.isActive ? undefined : { opacity: 0.6 },
          })}
        />
      </ContentCard>
    </ModuleLayout>
  );
}
