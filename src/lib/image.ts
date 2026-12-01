import {
  CHAT_IMAGE_KEEP_BELOW_BYTES,
  CHAT_IMAGE_MAX_EDGE,
  CHAT_IMAGE_QUALITY,
} from './chatUploadConstants';
import { isResizableImage, planImageResize } from './imageResize';

export const ACCEPT_IMAGES = 'image/jpeg,image/png,image/gif,image/webp';

// Khớp R2_IMAGE_MAX_BYTES ở BE: ảnh chat và Thư viện ảnh lưu trên R2
export const IMAGE_MAX_BYTES = 50 * 1024 * 1024;

// Khớp IMAGE_UPLOAD_MAX_BYTES ở BE: ảnh Bản tin vẫn lưu Cloudinary, gói hiện tại chỉ nhận tới 10 MB
export const NEWS_IMAGE_MAX_BYTES = 10 * 1024 * 1024;

const IMAGE_TYPES = new Set(ACCEPT_IMAGES.split(','));

export function imageFileError(
  file: { size: number; type: string },
  maxBytes = IMAGE_MAX_BYTES,
): string | null {
  if (!IMAGE_TYPES.has(file.type)) {
    return 'Chỉ nhận ảnh JPG, PNG, GIF, WebP.';
  }
  if (file.size > maxBytes) {
    return `Ảnh tối đa ${maxBytes / 1024 / 1024} MB.`;
  }
  return null;
}

export async function compressImage(file: File, max = 400) {
  if (file.type === 'image/gif' || file.size < 80_000) {
    return file;
  }
  return new Promise<File>((resolve) => {
    const image = new window.Image();
    const url = URL.createObjectURL(file);
    image.onload = () => {
      const scale = Math.min(1, max / Math.max(image.width, image.height));
      const width = Math.max(1, Math.round(image.width * scale));
      const height = Math.max(1, Math.round(image.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      canvas.getContext('2d')?.drawImage(image, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          URL.revokeObjectURL(url);
          if (!blob) {
            resolve(file);
            return;
          }
          resolve(new File([blob], file.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' }));
        },
        'image/jpeg',
        0.8,
      );
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    image.src = url;
  });
}

const EXT_BY_TYPE: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

/**
 * Nén ảnh chat trước khi gửi (cạnh dài tối đa CHAT_IMAGE_MAX_EDGE, xem planImageResize); bỏ luôn EXIF như vị trí GPS.
 * Không giải mã được, trình duyệt không xuất được ảnh, hay bản nén không nhẹ hơn thì gửi tệp gốc
 */
export async function prepareChatImage(file: File): Promise<File> {
  if (!isResizableImage(file.type)) {
    return file;
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new window.Image();
    image.src = url;
    await image.decode();
    // naturalWidth/Height đã xoay theo EXIF, drawImage cũng vẽ theo hướng đó nên ảnh dọc không bị nằm ngang
    const plan = planImageResize(
      { type: file.type, size: file.size, width: image.naturalWidth, height: image.naturalHeight },
      { maxEdge: CHAT_IMAGE_MAX_EDGE, keepBelowBytes: CHAT_IMAGE_KEEP_BELOW_BYTES },
    );
    if (!plan) {
      return file;
    }
    const canvas = document.createElement('canvas');
    canvas.width = plan.width;
    canvas.height = plan.height;
    const context = canvas.getContext('2d');
    if (!context) {
      return file;
    }
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, plan.width, plan.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, plan.type, CHAT_IMAGE_QUALITY),
    );
    // Safari cũ không xuất được WebP thì trả PNG: vẫn nhận nếu là loại BE cho phép và nhẹ hơn tệp gốc
    if (!blob || !EXT_BY_TYPE[blob.type] || blob.size >= file.size) {
      return file;
    }
    const name = (file.name || 'anh').replace(/\.[^.]*$/, '') + EXT_BY_TYPE[blob.type];
    return new File([blob], name, { type: blob.type, lastModified: file.lastModified });
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(url);
  }
}
