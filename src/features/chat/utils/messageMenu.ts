import { chatImagesOf, savableImageUrls } from '@/features/gallery/utils/chatImages';
import type { ChatMessage } from '@/types';
import { canEdit } from './edit';
import { canForward } from './forward';

export type MessageMenuItem = {
  key: string;
  label: string;
  danger?: boolean;
  disabled?: boolean;
};

/** Tin có phần chữ hiện như văn bản (bình chọn, thẻ, việc, báo cáo tự vẽ nội dung riêng). */
export function hasMessageText(message: ChatMessage): boolean {
  return (
    Boolean(message.content) &&
    !message.recalled &&
    !message.poll &&
    !message.rich &&
    !message.task &&
    !message.report
  );
}

/** Tin một ảnh (album nhiều ảnh vẽ bằng ImageAlbum, không sao chép được như một ảnh). */
export function hasSingleImage(message: ChatMessage): boolean {
  return Boolean(message.imageUrl) && !message.recalled && (message.images ?? []).length <= 1;
}

/**
 * Các thao tác của một tin, dùng chung cho menu chuột phải / nút "⋯" trên máy tính và bảng nhấn giữ trên điện thoại.
 * `key` là khoá mà useMessageActions xử lý.
 */
export function messageMenuItems(
  message: ChatMessage,
  options: { userId: string; mine: boolean; canSaveToCloud?: boolean; canPin?: boolean },
): MessageMenuItem[] {
  const savableImages = savableImageUrls(message).length;
  return [
    { key: 'reply', label: 'Trả lời tin nhắn', disabled: message.recalled },
    ...(canForward(message) ? [{ key: 'forward', label: 'Chuyển tiếp' }] : []),
    ...(options.canSaveToCloud && canForward(message)
      ? [{ key: 'saveCloud', label: 'Lưu vào Cloud' }]
      : []),
    ...(chatImagesOf(message).length ? [{ key: 'shareLibrary', label: 'Đưa lên thư viện' }] : []),
    ...(savableImages
      ? [
          {
            key: 'saveImages',
            label: savableImages > 1 ? `Lưu ${savableImages} ảnh về máy` : 'Lưu ảnh về máy',
          },
        ]
      : []),
    ...(hasMessageText(message) ? [{ key: 'copy', label: 'Sao chép tin nhắn' }] : []),
    ...(canEdit(message, options.userId) ? [{ key: 'edit', label: 'Sửa tin nhắn' }] : []),
    ...(hasSingleImage(message) ? [{ key: 'copyImage', label: 'Sao chép ảnh' }] : []),
    ...(options.canPin !== false && !message.viewOnce
      ? [
          {
            key: 'pin',
            label: message.pinned ? 'Bỏ ghim tin nhắn' : 'Ghim tin nhắn',
            disabled: message.recalled,
          },
        ]
      : []),
    ...(message.recalled ? [] : [{ key: 'select', label: 'Chọn nhiều tin' }]),
    { key: 'delete', label: 'Xóa tin nhắn' },
    ...(options.mine && !message.recalled
      ? [{ key: 'recall', label: 'Thu hồi tin nhắn', danger: true }]
      : []),
  ];
}
