import { SAVED_IMAGE_DEFAULT_EXT, SAVED_IMAGE_EXT, SAVED_IMAGE_PREFIX } from './chatUploadConstants';

const pad = (value: number, width = 2) => String(value).padStart(width, '0');

/**
 * Tên tệp khi tải ảnh chat về: `chatvcb-20261130-085407.jpg`, theo giờ máy người tải; đuôi suy từ mime của ảnh.
 * Album (`part.total > 1`) thêm số thứ tự `-01`, `-02`… để các ảnh cùng mốc giờ không trùng tên và giữ thứ tự khi sắp theo tên
 */
export function savedImageFilename(
  mimeType: string,
  at: Date,
  part?: { index: number; total: number },
): string {
  const mime = mimeType.split(';')[0].trim().toLowerCase();
  const ext = SAVED_IMAGE_EXT[mime] ?? SAVED_IMAGE_DEFAULT_EXT;
  const date = `${at.getFullYear()}${pad(at.getMonth() + 1)}${pad(at.getDate())}`;
  const time = `${pad(at.getHours())}${pad(at.getMinutes())}${pad(at.getSeconds())}`;
  const order =
    part && part.total > 1 ? `-${pad(part.index, Math.max(2, String(part.total).length))}` : '';
  return `${SAVED_IMAGE_PREFIX}-${date}-${time}${order}.${ext}`;
}
