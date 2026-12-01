// Khớp CHAT_FILE_DIRECT_MAX_BYTES ở BE (src/chat/constants/chat.constants.ts): tệp chat tải thẳng lên R2.
// 2.000.000.000 byte chứ không phải 2 GiB vì cột dung lượng ở BE là số nguyên 32-bit
export const CHAT_FILE_MAX_BYTES = 2_000_000_000;

export const CHAT_FILE_MAX_TEXT = 'Tệp tối đa 2 GB.';

// Khớp CHAT_FILE_MAX_BYTES ở BE: đường cũ gửi multipart qua BE, dùng khi trình duyệt không PUT thẳng lên R2 được
// (app Mac chạy file://, R2 chưa bật CORS, BE chưa cấu hình R2)
export const CHAT_FILE_LEGACY_MAX_BYTES = 200 * 1024 * 1024;

// Ảnh chat nén trước khi gửi: cạnh dài tối đa (như Messenger/Zalo), muốn giữ ảnh gốc thì gửi dạng tệp
export const CHAT_IMAGE_MAX_EDGE = 2048;

// Chất lượng JPEG/WebP khi nén ảnh chat
export const CHAT_IMAGE_QUALITY = 0.85;

// Ảnh đã nhỏ hơn mức này và không vượt cạnh tối đa thì gửi nguyên, không nén lại
export const CHAT_IMAGE_KEEP_BELOW_BYTES = 300 * 1024;

// Số ảnh vừa gửi được giữ blob trong máy để khỏi tải lại ảnh của chính mình; ảnh dán từ clipboard nằm trong RAM nên không giữ vô hạn
export const CHAT_SENT_IMAGE_BLOB_LIMIT = 60;

// Transform ảnh nhỏ 400 px cho ảnh chat cũ trên Cloudinary; khớp CloudinaryService.thumbnailUrl ở BE (ảnh nhỏ Thư viện)
export const CHAT_THUMB_CLOUDINARY_TRANSFORM = 'c_fill,f_auto,g_auto,h_400,q_auto,w_400';

// Tải ảnh chat về máy: ảnh chat không lưu tên gốc nên đặt tên `<tiền tố>-YYYYMMDD-HHmmss.<đuôi>`
export const SAVED_IMAGE_PREFIX = 'chatvcb';

// Đuôi tệp theo mime của ảnh tải về; mime lạ (vd. application/octet-stream) thì dùng SAVED_IMAGE_DEFAULT_EXT
export const SAVED_IMAGE_EXT: Readonly<Record<string, string>> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
};

export const SAVED_IMAGE_DEFAULT_EXT = 'jpg';
