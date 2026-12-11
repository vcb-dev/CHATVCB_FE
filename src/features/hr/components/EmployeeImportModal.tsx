import { Alert, Button, Empty, Input, Modal, Skeleton, Table, Tabs, Tag, Typography, message } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useMemo, useState, type ReactNode } from "react";
import {
  useEmployeeImportPreviewQuery,
  useImportEmployeesMutation,
} from "../hooks/useEmployeeImport";
import type { EmployeeImportCandidate, EmployeeImportResult } from "../types";

type ImportTab = "create" | "update";

const nameColumn: ColumnsType<EmployeeImportCandidate>[number] = {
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
};

const createColumns: ColumnsType<EmployeeImportCandidate> = [
  nameColumn,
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

const updateColumns: ColumnsType<EmployeeImportCandidate> = [
  { ...nameColumn, width: 280 },
  {
    title: "Thay đổi theo HRM",
    key: "changes",
    render: (_, p) =>
      p.changes.map((c) => (
        <div key={c.field}>
          <Typography.Text type="secondary">{c.label}: </Typography.Text>
          <Typography.Text delete type="secondary">
            {c.from || "(trống)"}
          </Typography.Text>
          {" → "}
          <Typography.Text strong>{c.to || "(trống)"}</Typography.Text>
        </div>
      )),
  },
];

function resultText(res: EmployeeImportResult): string {
  const done = [
    res.created ? `tạo ${res.created} tài khoản` : "",
    res.updated ? `cập nhật ${res.updated} tài khoản theo HRM` : "",
  ].filter(Boolean);
  const units =
    res.departmentsCreated || res.groupsCreated
      ? `, thêm ${res.departmentsCreated} phòng ban và ${res.groupsCreated} nhóm`
      : "";
  const managers = res.managerSync ? " Đang đọc người quản lý từ HRM." : "";
  return `Đã ${done.join(", ") || "tạo 0 tài khoản"}${units}.${managers}`;
}

/** Search over what a row shows: name, email, unit, job title and the HRM changes */
function matches(p: EmployeeImportCandidate, q: string): boolean {
  return [
    p.name,
    p.email,
    p.department,
    p.group,
    p.jobTitle,
    ...p.changes.flatMap((c) => [c.from, c.to]),
  ].some((v) => v?.toLocaleLowerCase("vi").includes(q));
}

/** `picked` null = every id offered; otherwise the picked ones still offered */
function selectedOf(picked: string[] | null, offered: EmployeeImportCandidate[]): string[] {
  const ids = offered.map((p) => p.hrmId);
  if (!picked) return ids;
  const keep = new Set(ids);
  return picked.filter((id) => keep.has(id));
}

/**
 * Preview of the people working on HRM, then create accounts for the ones picked and bring the picked
 * existing accounts in line with HRM.
 */
export function EmployeeImportModal({ onClose }: { onClose: () => void }) {
  const { data, isPending, error, refetch, isFetching } = useEmployeeImportPreviewQuery(true);
  const importMutation = useImportEmployeesMutation();
  const [pickedCreate, setPickedCreate] = useState<string[] | null>(null);
  const [pickedUpdate, setPickedUpdate] = useState<string[] | null>(null);
  const [tab, setTab] = useState<ImportTab | null>(null);
  const [query, setQuery] = useState("");
  const [failed, setFailed] = useState<EmployeeImportResult["failed"]>([]);

  const pending = useMemo(
    () => data?.people.filter((p) => !p.hasAccount) ?? [],
    [data],
  );
  const outdated = useMemo(
    () => data?.people.filter((p) => p.hasAccount && p.changes.length > 0) ?? [],
    [data],
  );
  const createIds = selectedOf(pickedCreate, pending);
  const updateIds = selectedOf(pickedUpdate, outdated);
  const activeTab: ImportTab = tab ?? (pending.length ? "create" : "update");
  const q = query.trim().toLocaleLowerCase("vi");
  const shownCreate = useMemo(
    () => (q ? pending.filter((p) => matches(p, q)) : pending),
    [pending, q],
  );
  const shownUpdate = useMemo(
    () => (q ? outdated.filter((p) => matches(p, q)) : outdated),
    [outdated, q],
  );
  const total = createIds.length + updateIds.length;

  const submit = () =>
    importMutation.mutate([...createIds, ...updateIds], {
      onSuccess: (res) => {
        if (res.failed.length) {
          message.warning(resultText(res));
          setFailed(res.failed);
          setPickedCreate(null);
          setPickedUpdate(null);
          return;
        }
        message.success(resultText(res));
        onClose();
      },
      onError: (err: Error) => message.error(err.message),
    });

  const table = (
    rows: EmployeeImportCandidate[],
    columns: ColumnsType<EmployeeImportCandidate>,
    selected: string[],
    onPick: (ids: string[]) => void,
  ) => (
    <Table
      rowKey="hrmId"
      size="small"
      columns={columns}
      dataSource={rows}
      pagination={{ pageSize: 50, showSizeChanger: false }}
      scroll={{ y: 340 }}
      rowSelection={{
        selectedRowKeys: selected,
        preserveSelectedRowKeys: true,
        onChange: (keys) => onPick(keys.map(String)),
      }}
    />
  );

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
  } else if (!pending.length && !outdated.length) {
    body = (
      <Empty
        description={`Cả ${data.people.length} người đang làm trên HRM đều đã có tài khoản ChatVCB và khớp thông tin HRM.`}
      />
    );
  } else {
    const upToDate = data.people.length - pending.length - outdated.length;
    const units = [
      data.newDepartments.length
        ? `${data.newDepartments.length} phòng ban (${data.newDepartments.join(", ")})`
        : "",
      data.newGroups.length ? `${data.newGroups.length} nhóm (${data.newGroups.join(", ")})` : "",
    ].filter(Boolean);
    body = (
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <Alert
          type="info"
          showIcon
          message={
            `HRM có ${data.people.length} người đang làm: ${pending.length} chưa có tài khoản, ` +
            `${outdated.length} đã có nhưng khác HRM, ${upToDate} đã khớp` +
            (data.noEmail ? `, ${data.noEmail} người không có email nên bỏ qua.` : ".")
          }
          description={
            <>
              {units.length ? <div>Sẽ thêm {units.join(" và ")} theo HRM.</div> : null}
              <div>
                Tài khoản mới chỉ đăng nhập bằng Google; người có nhãn "Google + mật khẩu" đăng
                nhập thêm được bằng mật khẩu mặc định.
              </div>
              {outdated.length ? (
                <div>
                  Tài khoản đã có chỉ được sửa các ô khác HRM; mật khẩu, vai trò và team chat giữ
                  nguyên.
                </div>
              ) : null}
            </>
          }
        />
        {failed.length ? (
          <Alert
            type="error"
            showIcon
            message={`${failed.length} người chưa xử lý được`}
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
        <Tabs
          activeKey={activeTab}
          onChange={(key) => setTab(key as ImportTab)}
          items={[
            {
              key: "create",
              label: `Tạo mới (${pending.length})`,
              disabled: !pending.length,
              children: table(shownCreate, createColumns, createIds, setPickedCreate),
            },
            {
              key: "update",
              label: `Cập nhật theo HRM (${outdated.length})`,
              disabled: !outdated.length,
              children: table(shownUpdate, updateColumns, updateIds, setPickedUpdate),
            },
          ]}
        />
      </div>
    );
  }

  const okText =
    [
      createIds.length ? `Tạo ${createIds.length} tài khoản` : "",
      updateIds.length ? `Cập nhật ${updateIds.length} tài khoản` : "",
    ]
      .filter(Boolean)
      .join(" · ") || "Chưa chọn ai";

  return (
    <Modal
      open
      width={980}
      title="Lấy nhân viên từ HRM"
      okText={okText}
      cancelText="Đóng"
      okButtonProps={{ disabled: !total }}
      confirmLoading={importMutation.isPending}
      maskClosable={false}
      onOk={submit}
      onCancel={onClose}
    >
      {body}
    </Modal>
  );
}
