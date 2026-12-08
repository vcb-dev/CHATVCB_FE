/**
 * Mức hẹn giờ tự hủy người gửi chọn được. `seconds` phải khớp BE CHAT_MESSAGE_EXPIRY_SECONDS
 * (CHATVCB_BE/src/chat/constants/chat.constants.ts), BE từ chối giá trị khác.
 */
export const MESSAGE_EXPIRY_OPTIONS = [
  { seconds: 60, label: '1 phút' },
  { seconds: 300, label: '5 phút' },
  { seconds: 3600, label: '1 giờ' },
  { seconds: 86400, label: '1 ngày' },
  { seconds: 604800, label: '7 ngày' },
] as const;

