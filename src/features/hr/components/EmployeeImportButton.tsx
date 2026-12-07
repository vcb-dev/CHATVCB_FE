import { CloudDownloadOutlined } from "@ant-design/icons";
import { Button, Tooltip } from "antd";
import { useState } from "react";
import { useManagerSyncQuery } from "@/features/user-managers/hooks/useUserManagers";
import { EmployeeImportModal } from "./EmployeeImportModal";

/** Create accounts for the people working on HRM (disabled until HRM_API_URL / HRM_API_KEY are set on the server). */
export function EmployeeImportButton() {
  const hrmEnabled = useManagerSyncQuery(true).data?.hrmEnabled;
  const [open, setOpen] = useState(false);

  return (
    <>
      <Tooltip
        title={
          hrmEnabled === false
            ? "Chưa kết nối HRM"
            : "Tạo tài khoản cho người đang làm trên HRM"
        }
      >
        {/* span keeps the tooltip working while the button is disabled */}
        <span>
          <Button
            icon={<CloudDownloadOutlined />}
            disabled={hrmEnabled !== true}
            onClick={() => setOpen(true)}
          >
            Lấy nhân viên từ HRM
          </Button>
        </span>
      </Tooltip>
      {/* Mounted only while open, so HRM is read again each time */}
      {open ? <EmployeeImportModal onClose={() => setOpen(false)} /> : null}
    </>
  );
}
