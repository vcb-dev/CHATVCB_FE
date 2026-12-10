import { MESSAGE_EXPIRY_UNITS } from '@/lib/messageExpiryConstants';
import type { ChatMessage } from '@/types';

/** Nhãn của một mức hẹn giờ bất kỳ: 45 → "45 giây", 90 → "1 phút 30 giây", 93600 → "1 ngày 2 giờ". */
export function expiryLabel(seconds: number): string {
  let rest = Math.max(0, Math.round(seconds));
  const parts: string[] = [];
  for (const unit of MESSAGE_EXPIRY_UNITS) {
    const count = Math.floor(rest / unit.seconds);
    if (count > 0) {
      parts.push(`${count} ${unit.label}`);
      rest -= count * unit.seconds;
    }
  }
  return parts.join(' ') || '0 giây';
}

/** Thời gian còn lại trước khi tin tự hủy: "0:42", "12:05", "3 giờ", "6 ngày". */
export function remainingLabel(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  if (totalSec < 3600) {
    const minutes = Math.floor(totalSec / 60);
    const seconds = totalSec % 60;
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
  }
  if (totalSec < 86400) {
    return `${Math.ceil(totalSec / 3600)} giờ`;
  }
  return `${Math.ceil(totalSec / 86400)} ngày`;
}

/** Bản tin đã hủy tại chỗ khi tới giờ (BE quét chậm vài giây sẽ gửi bản chính thức sau). */
export function expiredCopy(message: ChatMessage): ChatMessage {
  return {
    ...message,
    recalled: true,
    expired: true,
    content: '',
    imageId: null,
    imageUrl: null,
    images: [],
    fileId: null,
    fileUrl: null,
    fileName: null,
    rich: null,
    poll: null,
    reactions: [],
    pinned: false,
  };
}

/** Chữ thay cho tin đã bị thu hồi hoặc tự hủy. */
export function recalledText(message: { recalled?: boolean; expired?: boolean }): string {
  return message.expired ? 'Tin nhắn đã tự hủy' : 'Tin nhắn đã được thu hồi';
}
