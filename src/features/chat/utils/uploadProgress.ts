import { useSyncExternalStore } from 'react';

// % tải lên của tin đang gửi: tệp theo clientId của tin tạm, từng ảnh theo imageUploadKey. Chỉ thẻ tệp/ô ảnh
// của tin đó nghe, nên tiến trình đổi liên tục không làm vẽ lại cả danh sách tin
const progress = new Map<string, number>();
const listeners = new Set<() => void>();

/** Khoá % của ảnh thứ `index` trong tin tạm `clientId`: chưa có = đang chờ lượt, 100 = đã lên xong */
export function imageUploadKey(clientId: string, index: number): string {
  return `${clientId}#${index}`;
}

/** Bỏ % mọi ảnh của tin `clientId` (đã thay bằng tin thật / đã xoá tin lỗi) */
export function clearImageProgress(clientId: string) {
  const prefix = `${clientId}#`;
  const keys = [...progress.keys()].filter((key) => key.startsWith(prefix));
  if (!keys.length) {
    return;
  }
  keys.forEach((key) => progress.delete(key));
  listeners.forEach((listener) => listener());
}

/** null: xoá khi gửi xong / lỗi */
export function setUploadProgress(key: string, percent: number | null) {
  if (percent === null ? !progress.has(key) : progress.get(key) === percent) {
    return;
  }
  if (percent === null) {
    progress.delete(key);
  } else {
    progress.set(key, percent);
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** % đang tải của tin `key`; undefined khi không có tệp đang tải (đường cũ qua BE không đo được %) */
export function useUploadProgress(key?: string | null): number | undefined {
  return useSyncExternalStore(subscribe, () => (key ? progress.get(key) : undefined));
}
