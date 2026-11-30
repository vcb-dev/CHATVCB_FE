import type { ChatMessage } from '@/types';

/** GIF chọn từ kho online hoặc bộ GIF nội bộ đều không đưa lên thư viện */
const ONLINE_GIF_HOSTS = ['tenor.com', 'klipy.com'];

function isGifAsset(url: string): boolean {
  return url.startsWith('/GIF/') || ONLINE_GIF_HOSTS.some((host) => url.includes(host));
}

/** Ảnh trong tin nhắn đưa được lên thư viện. BE vẫn từ chối GIF và ảnh đã thu hồi */
export function chatImagesOf(message: ChatMessage): { id: string; url: string }[] {
  if (message.recalled) {
    return [];
  }
  const images = message.images?.length
    ? message.images
    : message.imageId && message.imageUrl
      ? [{ id: message.imageId, url: message.imageUrl }]
      : [];
  return images.filter((image) => !isGifAsset(image.url));
}
