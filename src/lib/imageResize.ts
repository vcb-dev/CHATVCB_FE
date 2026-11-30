// Quyết định nén ảnh chat trước khi gửi. Không import gì để chạy kiểm được bằng node --experimental-strip-types

// GIF không nằm đây: vẽ lại qua canvas thì mất chuyển động
const RESIZABLE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export type ImageResizePlan = { width: number; height: number; type: 'image/jpeg' | 'image/webp' };

export function isResizableImage(type: string): boolean {
  return RESIZABLE_TYPES.has(type);
}

/**
 * Kích thước + định dạng xuất; null = gửi nguyên tệp (GIF, loại lạ, hoặc ảnh đã nhỏ cả cạnh lẫn dung lượng).
 * JPEG giữ JPEG. PNG/WebP xuất WebP vì có thể có nền trong suốt mà JPEG thì không giữ được
 */
export function planImageResize(
  image: { type: string; size: number; width: number; height: number },
  limits: { maxEdge: number; keepBelowBytes: number },
): ImageResizePlan | null {
  if (!isResizableImage(image.type)) {
    return null;
  }
  const longest = Math.max(image.width, image.height);
  if (longest <= limits.maxEdge && image.size <= limits.keepBelowBytes) {
    return null;
  }
  const scale = Math.min(1, limits.maxEdge / longest);
  return {
    width: Math.max(1, Math.round(image.width * scale)),
    height: Math.max(1, Math.round(image.height * scale)),
    type: image.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp',
  };
}
