import { SyncOutlined } from "@ant-design/icons";
import { Button, Tooltip } from "antd";
import { formatDue } from "@/lib/tasks";
import { MANAGER_DAILY_SYNC_LABEL } from "@/lib/userManagerConstants";
import {
  useManagerSyncQuery,
  useStartManagerSyncMutation,
} from "../hooks/useUserManagers";

/** Re-read every person's manager from HRM (runs in the background; also runs every morning). */
export function ManagerSyncButton() {
  const { data: status } = useManagerSyncQuery(true);
  const start = useStartManagerSyncMutation();
  const running = !!status?.running || start.isPending;
  const notConnected = status?.hrmEnabled === false;
  const progress =
    status?.running && status.total > 0 ? ` ${status.done}/${status.total}` : "";
  const tip = notConnected
    ? "Chưa kết nối HRM"
    : !running && status?.finishedAt
      ? `Lần cuối ${formatDue(status.finishedAt)} · tự đọc mỗi sáng ${MANAGER_DAILY_SYNC_LABEL}`
      : `Tự đọc mỗi sáng ${MANAGER_DAILY_SYNC_LABEL}`;

  return (
    <Tooltip title={tip}>
      {/* span keeps the tooltip working while the button is disabled */}
      <span>
        <Button
          icon={<SyncOutlined spin={running} />}
          disabled={running || notConnected}
          onClick={() => start.mutate()}
        >
          {running ? `Đang đọc từ HRM${progress}` : "Lấy người quản lý từ HRM"}
        </Button>
      </span>
    </Tooltip>
  );
}
