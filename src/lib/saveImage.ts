import { message } from 'antd';
import { api } from '@/api/client';
import { savedImageFilename } from './saveImageName';

const TOAST_KEY = 'chat-image-save';

/** Lưu blob qua link `download`; app desktop (Electron) tự hỏi chỗ lưu cho mỗi link như vậy */
function triggerDownload(blob: Blob, filename: string) {
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(href), 10_000);
}

/** Save an image made in the app (e.g. an edited photo) under the usual `chatvcb-<time>` name */
export function saveImageBlob(blob: Blob) {
  triggerDownload(blob, savedImageFilename(blob.type, new Date()));
}

/**
 * Tải một ảnh chat về máy. Phải đi qua blob vì thuộc tính `download` không có tác dụng với link khác domain (R2, Cloudinary)
 */
export async function saveImage(src: string): Promise<void> {
  void message.loading({ key: TOAST_KEY, content: 'Đang tải ảnh...', duration: 0 });
  try {
    const blob = await api.download(src);
    triggerDownload(blob, savedImageFilename(blob.type, new Date()));
    message.destroy(TOAST_KEY);
  } catch {
    void message.error({ key: TOAST_KEY, content: 'Không tải được ảnh.' });
  }
}

function reportDone(saved: number, total: number, where: string) {
  if (saved === total) {
    void message.success({ key: TOAST_KEY, content: `Đã lưu ${total} ảnh${where}.` });
  } else if (saved > 0) {
    void message.warning({ key: TOAST_KEY, content: `Đã lưu ${saved}/${total} ảnh${where}; ${total - saved} ảnh không tải được.` });
  } else {
    void message.error({ key: TOAST_KEY, content: 'Không tải được ảnh.' });
  }
}

/**
 * Lưu cả album về máy, tuần tự từng ảnh, tên `chatvcb-<giờ>-01.jpg`… theo đúng thứ tự trong tin.
 * App desktop bản mới: hỏi thư mục một lần rồi ghi hết vào đó (saveFolder.cjs). Web và app bản cũ: tải từng ảnh
 * (Chrome hỏi "cho phép tải nhiều tệp" một lần; app bản cũ hiện hộp thoại lưu cho từng ảnh)
 */
export async function saveImages(srcs: string[]): Promise<void> {
  if (srcs.length <= 1) {
    if (srcs[0]) {
      await saveImage(srcs[0]);
    }
    return;
  }
  const total = srcs.length;
  const at = new Date();
  const desktop = window.chatvcb;
  const folderApi =
    desktop?.pickSaveFolder && desktop.saveToFolder && desktop.releaseSaveFolder
      ? { pick: desktop.pickSaveFolder, save: desktop.saveToFolder, release: desktop.releaseSaveFolder }
      : null;

  let folder: { token: string; name: string } | null = null;
  if (folderApi) {
    try {
      folder = await folderApi.pick(`Chọn thư mục để lưu ${total} ảnh`);
    } catch {
      void message.error({ key: TOAST_KEY, content: 'Không mở được hộp thoại chọn thư mục.' });
      return;
    }
    if (!folder) {
      return;
    }
  }

  let saved = 0;
  try {
    for (const [i, src] of srcs.entries()) {
      void message.loading({ key: TOAST_KEY, content: `Đang lưu ảnh ${i + 1}/${total}...`, duration: 0 });
      try {
        const blob = await api.download(src);
        const filename = savedImageFilename(blob.type, at, { index: i + 1, total });
        if (folderApi && folder) {
          await folderApi.save(folder.token, filename, new Uint8Array(await blob.arrayBuffer()));
        } else {
          triggerDownload(blob, filename);
        }
        saved += 1;
      } catch {
        // Ảnh lỗi thì bỏ qua, lưu tiếp ảnh sau; cuối cùng báo số ảnh không tải được
      }
    }
  } finally {
    if (folderApi && folder) {
      folderApi.release(folder.token);
    }
  }
  reportDone(saved, total, folder ? ` vào thư mục “${folder.name}”` : '');
}
