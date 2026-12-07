import { Alert, Button, Empty, Input, Modal, Skeleton, Table, Tag, Typography, message } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useMemo, useState, type ReactNode } from "react";
import {
  useEmployeeImportPreviewQuery,
  useImportEmployeesMutation,
} from "../hooks/useEmployeeImport";
import type { EmployeeImportCandidate, EmployeeImportResult } from "../types";

const columns: ColumnsType<EmployeeImportCandidate> = [
  {
    title: "Họ tên",
    key: "name",
    render: (_, p) => (
      <div style={{ minWidth: 0 }}>
        <div>{p.name}</div>
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {p.email}
        </Typography.Text>
      </div>
    ),
  },
  {
    title: "Phòng ban › Nhóm",
    key: "department",
    render: (_, p) =>
      p.department ? (
        `${p.department}${p.group ? ` › ${p.group}` : ""}`
      ) : (
        <Typography.Text type="secondary">Chưa có</Typography.Text>
      ),
  },
  {
    title: "Chức danh",
    dataIndex: "jobTitle",
    render: (v: string | null) => v ?? "—",
  },
  {
    title: "Team chat",
    dataIndex: "chatTeam",
    width: 100,
    render: (v: string) => <Tag>{v}</Tag>,
  },
  {
    title: "Đăng nhập",
    dataIndex: "passwordLogin",
    width: 150,
    render: (v: boolean) =>
      v ? <Tag color="blue">Google + mật khẩu</Tag> : <Tag>Google</Tag>,
  },
];

function resultText(res: EmployeeImportResult): string {
  const units =
    res.departmentsCreated || res.groupsCreated
      ? `, thêm ${res.departmentsCreated} phòng ban và ${res.groupsCreated} nhóm`
      : "";
  const managers = res.managerSync ? " Đang đọc người quản lý từ HRM." : "";
  return `Đã tạo ${res.created} tài khoản${units}.${managers}`;
}

/** Preview of the people working on HRM, then create accounts for the ones picked. */
export function EmployeeImportModal({ onClose }: { onClose: () => void }) {
  const { data, isPending, error, refetch, isFetching } = useEmployeeImportPreviewQuery(true);
  const importMutation = useImportEmployeesMutation();
  /** null = everyone without an account */
  const [picked, setPicked] = useState<string[] | null>(null);
  const [query, setQuery] = useState("");
  const [failed, setFailed] = useState<EmployeeImportResult["failed"]>([]);

  const pending = useMemo(
    () => data?.people.filter((p) => !p.hasAccount) ?? [],
    [data],
  );
  const pendingIds = useMemo(() => new Set(pending.map((p) => p.hrmId)), [pending]);
  const selectedIds = picked
    ? picked.filter((id) => pendingIds.has(id))
    : [...pendingIds];
  const shown = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("vi");
    if (!q) return pending;
    return pending.filter((p) =>
      [p.name, p.email, p.department, p.group, p.jobTitle].some((v) =>
        v?.toLocaleLowerCase("vi").includes(q),
      ),
    );
  }, [pending, query]);

  const submit = () =>
    importMutation.mutate(selectedIds, {
      onSuccess: (res) => {
        if (res.failed.length) {
          message.warning(resultText(res));
          setFailed(res.failed);
          setPicked(null);
          return;
        }
        message.success(resultText(res));
        onClose();
      },
      onError: (err: Error) => message.error(err.message),
    });

  let body: ReactNode;
  if (isPending) {
    body = <Skeleton active paragraph={{ rows: 8 }} />;
  } else if (error) {
    body = (
      <Alert
        type="error"
        showIcon
        message="Không đọc được danh sách nhân sự từ HRM"
        description={error instanceof Error ? error.message : "Lỗi không xác định"}
        action={
          <Button size="small" loading={isFetching} onClick={() => void refetch()}>
            Thử lại
          </Button>
        }
      />
    );
  } else if (!pending.length) {
    body = (
      <Empty
        description={`Cả ${data.people.length} người đang làm trên HRM đều đã có tài khoản ChatVCB.`}
      />
    );
  } else {
    const existing = data.people.length - pending.length;
    const units = [
      data.newDepartments.length
        ? `${data.newDepartments.length} phòng ban (${data.newDepartments.join(", ")})`
        : "",
      data.newGroups.length ? `${data.newGroups.length} nhóm` : "",
    ].filter(Boolean);
    body = (
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <Alert
          type="info"
          showIcon
          message={
            `HRM có ${data.people.length} người đang làm: ${pending.length} chưa có tài khoản, ` +
            `${existing} đã có (giữ nguyên)` +
            (data.noEmail ? `, ${data.noEmail} người không có email nên bỏ qua.` : ".")
          }
          description={
            <>
              {units.length ? <div>Sẽ thêm {units.join(" và ")} theo HRM.</div> : null}
              <div>
                Tài khoản mới chỉ đăng nhập bằng Google; người có nhãn "Google + mật khẩu" đăng
                nhập thêm được bằng mật khẩu mặc định.
              </div>
            </>
          }
        />
        {failed.length ? (
          <Alert
            type="error"
            showIcon
            message={`${failed.length} người chưa tạo được`}
            description={failed.slice(0, 10).map((f) => (
              <div key={f.email}>
                {f.email}: {f.reason}
              </div>
            ))}
          />
        ) : null}
        <Input.Search
          allowClear
          placeholder="Tìm theo tên, email, phòng ban, chức danh"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Table
          rowKey="hrmId"
          size="small"
          columns={columns}
          dataSource={shown}
          pagination={{ pageSize: 50, showSizeChanger: false }}
          scroll={{ y: 380 }}
          rowSelection={{
            selectedRowKeys: selectedIds,
            preserveSelectedRowKeys: true,
            onChange: (keys) => setPicked(keys.map(String)),
          }}
        />
      </div>
    );
  }

  return (
    <Modal
      open
      width={980}
      title="Lấy nhân viên từ HRM"
      okText={`Tạo ${selectedIds.length} tài khoản`}
      cancelText="Đóng"
      okButtonProps={{ disabled: !selectedIds.length }}
      confirmLoading={importMutation.isPending}
      maskClosable={false}
      onOk={submit}
      onCancel={onClose}
    >
      {body}
    </Modal>
  );
}
