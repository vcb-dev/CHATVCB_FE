import { Tag, Typography } from "antd";
import type { UserManagerLink } from "../types";
import { managerSourceLabel } from "../utils/managerChoice";

/** A person's manager in the employee list. No link = never read from HRM. */
export function ManagerCell({ link }: { link: UserManagerLink | undefined }) {
  if (!link) {
    return (
      <Typography.Text type="secondary" title="Chưa đọc từ HRM">
        —
      </Typography.Text>
    );
  }
  if (!link.manager) {
    return (
      <Tag color="gold" title={link.note ?? undefined}>
        Chưa có
      </Tag>
    );
  }
  return (
    <div style={{ minWidth: 0 }} title={link.note ?? undefined}>
      <div style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
        {link.manager.name}
      </div>
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        {managerSourceLabel(link)}
      </Typography.Text>
    </div>
  );
}
