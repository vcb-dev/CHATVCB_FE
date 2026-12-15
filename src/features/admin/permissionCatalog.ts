import type { PermissionGroup } from "./types";

/** Dự phòng khi BE chưa trả nhãn (cache cũ). */
const FALLBACK_LABELS: Record<string, string> = {
  "*": "Toàn quyền hệ thống",
  "departments.read": "Xem phòng ban và nhóm",
  "departments.create": "Thêm phòng ban",
  "departments.update": "Sửa phòng ban / nhóm",
  "departments.delete": "Xóa phòng ban",
  "users.read": "Xem danh sách tài khoản",
  "users.create": "Tạo tài khoản mới",
  "users.update": "Sửa thông tin tài khoản",
  "users.deactivate": "Khóa tài khoản",
  "users.assign_role": "Gán vai trò cho tài khoản",
  "roles.read": "Xem vai trò và quyền",
  "roles.create": "Tạo vai trò mới",
  "roles.update": "Sửa vai trò và phân quyền",
  "roles.delete": "Xóa vai trò",
  "employees.read": "Xem hồ sơ nhân viên",
  "employees.read_sensitive": "Xem thông tin nhạy cảm (CCCD, lương…)",
  "employees.create": "Tạo hồ sơ nhân viên",
  "employees.update": "Cập nhật hồ sơ nhân viên",
  "employees.update_sensitive": "Sửa thông tin nhạy cảm",
  "gallery.review": "Duyệt ảnh, gỡ ảnh và quản lý album",
  "gallery.read_private": "Xem ảnh private trong Thư viện ảnh",
  "news.publish": "Soạn, đăng, sửa và xóa bản tin",
  "news.facebook": "Kết nối Page Facebook để tự đăng bản tin",
  "profile.rename": "Tự đổi tên hiển thị",
};

export function normalizeCatalogGroups(
  groups: PermissionGroup[] | { key: string; label: string; items: unknown[] }[],
): PermissionGroup[] {
  return groups.map((group) => ({
    key: group.key,
    label: group.label,
    items: group.items.map((item) => {
      if (typeof item === "string") {
        return { key: item, label: FALLBACK_LABELS[item] ?? item };
      }
      const row = item as { key: string; label?: string };
      return {
        key: row.key,
        label: row.label ?? FALLBACK_LABELS[row.key] ?? row.key,
      };
    }),
  }));
}

export function permissionKeysInGroup(group: PermissionGroup): string[] {
  return group.items.map((item) => item.key);
}

/** Chuẩn hóa quyền role admin (*) thành tick đủ trên UI. */
export function permissionsForRoleEditor(
  rolePermissions: string[],
  groups: PermissionGroup[],
): string[] {
  const known = groups.flatMap((group) => permissionKeysInGroup(group));
  if (rolePermissions.includes("*")) {
    return known;
  }
  // Roles saved before a permission was retired (users.reset_password) still hold its key,
  // and the BE rejects unknown keys; keep everything while the catalog has not loaded
  const catalog = new Set(known);
  return rolePermissions.filter(
    (item) => item !== "*" && (!catalog.size || catalog.has(item)),
  );
}
