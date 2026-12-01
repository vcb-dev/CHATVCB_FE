// Gửi ảnh chat: nén trước (prepareChatImage) rồi POST multipart qua BE kèm % tiến trình.
// Ảnh nhỏ sau khi nén nên vẫn đi qua BE (BE kiểm thành viên phòng + loại ảnh), không cần tải thẳng lên R2 như tệp
import { prepareChatImage } from '@/lib/image';
import type { GalleryImage } from '@/types';
import { ApiError } from './client';
import { API_URL, authedUpload } from './session';

async function failure(response: Response): Promise<ApiError> {
  let message = 'Không tải được ảnh lên.';
  try {
    const data = (await response.json()) as { message?: string | string[] };
    if (Array.isArray(data.message)) {
      message = data.message.join(', ');
    } else if (data.message) {
      message = data.message;
    }
  } catch {
    // thân lỗi không phải JSON
  }
  return new ApiError(message, response.status);
}

export async function uploadChatImage(
  roomId: string,
  file: File,
  onProgress?: (percent: number) => void,
): Promise<GalleryImage> {
  const body = new FormData();
  body.append('file', await prepareChatImage(file));
  const response = await authedUpload(`${API_URL}/rooms/${roomId}/images`, body, onProgress);
  if (!response.ok) {
    throw await failure(response);
  }
  onProgress?.(100);
  return (await response.json()) as GalleryImage;
}
