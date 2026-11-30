// URL ảnh nhỏ (vuông 400 px) của ảnh chat, cho dải "Ảnh/Video" và lưới ảnh của phòng.
// Hàm thuần (chỉ import hằng số) để chạy kiểm được bằng node
import { CHAT_THUMB_CLOUDINARY_TRANSFORM } from '@/lib/chatUploadConstants';

// Ảnh trên R2: .../(room|lib)/YYYY/MM/DD/<tên>.<đuôi>, ảnh nhỏ là <tên>_thumb.webp cùng thư mục (thumbKeyOf ở BE).
// Tên không có "_" nên link đã là ảnh nhỏ không khớp nữa
const R2_IMAGE = /^(.*\/(?:room|lib)\/\d{4}\/\d{2}\/\d{2}\/[A-Za-z0-9-]+)\.(?:jpg|png|gif|webp)$/;

// Ảnh cũ trên Cloudinary: chèn transform ngay sau /image/upload/
const CLOUDINARY_IMAGE = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/;

/** null = không có ảnh nhỏ (GIF ngoài, blob, đã là ảnh nhỏ): dùng luôn ảnh đầy đủ */
export function thumbUrlOf(url: string): string | null {
  const r2 = R2_IMAGE.exec(url);
  if (r2) {
    return `${r2[1]}_thumb.webp`;
  }
  const cloudinary = CLOUDINARY_IMAGE.exec(url);
  if (cloudinary) {
    return `${cloudinary[1]}${CHAT_THUMB_CLOUDINARY_TRANSFORM}/${cloudinary[2]}`;
  }
  return null;
}
