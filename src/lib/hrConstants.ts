/** Full email address (the account signs in with exactly this email) */
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const CONTRACT_TYPE_OPTIONS = [
  { value: "Chính thức", label: "Chính thức" },
  { value: "Thử việc", label: "Thử việc" },
  { value: "Không xác định thời hạn", label: "Không xác định thời hạn" },
];

export const ACCOUNT_STATUS_OPTIONS = [
  { value: true, label: "Đang hoạt động" },
  { value: false, label: "Ngừng hoạt động" },
];

/** Employee list filter values that are not a department name */
export const DEPARTMENT_FILTER_UNASSIGNED = "__unassigned__";
