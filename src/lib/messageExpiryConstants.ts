/**
 * Hẹn giờ tự hủy: người gửi chọn một mức có sẵn hoặc tự nhập (số nguyên giây trong khoảng MIN..MAX).
 * MIN/MAX phải khớp BE CHAT_MESSAGE_EXPIRY_MIN_SEC / _MAX_SEC (CHATVCB_BE/src/chat/constants/chat.constants.ts).
 */
export const MESSAGE_EXPIRY_MIN_SEC = 5;
export const MESSAGE_EXPIRY_MAX_SEC = 604_800;

export const MESSAGE_EXPIRY_OPTIONS = [
  { seconds: 10, label: '10 giây' },
  { seconds: 30, label: '30 giây' },
  { seconds: 60, label: '1 phút' },
  { seconds: 300, label: '5 phút' },
  { seconds: 3600, label: '1 giờ' },
  { seconds: 86400, label: '1 ngày' },
  { seconds: 604800, label: '7 ngày' },
] as const;

/** Đơn vị cho ô "Tùy chỉnh", từ lớn tới nhỏ (expiryLabel cũng tách theo thứ tự này). */
export const MESSAGE_EXPIRY_UNITS = [
  { seconds: 86400, label: 'ngày' },
  { seconds: 3600, label: 'giờ' },
  { seconds: 60, label: 'phút' },
  { seconds: 1, label: 'giây' },
] as const;
