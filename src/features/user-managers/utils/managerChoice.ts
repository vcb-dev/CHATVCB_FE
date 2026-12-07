import {
  MANAGER_CHOICE_HRM,
  MANAGER_CHOICE_NONE,
  MANAGER_DAILY_SYNC_LABEL,
  MANAGER_VIA_LABEL,
} from "@/lib/userManagerConstants";
import type { UserManagerInput, UserManagerLink } from "../types";

const NOT_CONNECTED_HINT = `Chưa kết nối HRM. Có key thì tự đọc theo email (mỗi sáng ${MANAGER_DAILY_SYNC_LABEL}).`;

/** Select value for a saved link: no link or HRM → follow HRM */
export function managerChoiceOf(link: UserManagerLink | undefined): string {
  if (link?.source !== "manual") return MANAGER_CHOICE_HRM;
  return link.manager?.id ?? MANAGER_CHOICE_NONE;
}

export function managerInputOf(choice: string): UserManagerInput {
  if (choice === MANAGER_CHOICE_HRM) return { source: "hrm" };
  return {
    source: "manual",
    managerId: choice === MANAGER_CHOICE_NONE ? null : choice,
  };
}

/** Where the manager came from, for lists */
export function managerSourceLabel(link: UserManagerLink): string {
  if (link.source === "manual") return "Đặt tay";
  return link.via ? MANAGER_VIA_LABEL[link.via] : "Theo HRM";
}

/** Text under the manager select, for the current choice */
export function managerHint(opts: {
  choice: string;
  link: UserManagerLink | undefined;
  hrmEnabled: boolean;
  /** Adding a new person (no saved link yet) */
  isNew: boolean;
}): string {
  const { choice, link, hrmEnabled, isNew } = opts;
  if (choice === MANAGER_CHOICE_NONE) {
    return "Không có người quản lý. Đồng bộ HRM không ghi đè.";
  }
  if (choice !== MANAGER_CHOICE_HRM) return "Đặt tay. Đồng bộ HRM không ghi đè.";
  if (!hrmEnabled) return NOT_CONNECTED_HINT;
  if (isNew) {
    return `Thêm xong đọc ngay người quản lý trên HRM theo email (mỗi sáng ${MANAGER_DAILY_SYNC_LABEL} cũng tự đọc lại).`;
  }
  if (!link) {
    return `Chưa đọc từ HRM. Bấm "Lấy người quản lý từ HRM" ở danh sách nhân sự (mỗi sáng ${MANAGER_DAILY_SYNC_LABEL} cũng tự đọc).`;
  }
  if (link.source === "manual") return "Lưu thì đọc ngay người quản lý từ HRM.";
  if (link.manager && link.via) {
    return `${MANAGER_VIA_LABEL[link.via]} theo HRM: ${link.manager.name}.`;
  }
  return `Theo HRM chưa tìm được (${link.note ?? "không rõ lý do"}).`;
}
