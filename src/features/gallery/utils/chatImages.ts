import type { ChatMessage } from '@/types';

/** GIF chọn từ kho online hoặc bộ GIF nội bộ đều không đưa lên thư viện */
const ONLINE_GIF_HOSTS = ['tenor.com', 'klipy.com'];

function isOnlineGif(url: string): boolean {
  return ONLINE_GIF_HOSTS.some((host) => url.includes(host));
}

function isGifAsset(url: string): boolean {
  return url.startsWith('/GIF/') || isOnlineGif(url);
}

/** URL ảnh của tin để "Lưu về máy", đúng thứ tự trong album. GIF online (KLIPY/Tenor) là link ngoài nên không lưu; GIF nội bộ thì được */
export function savableImageUrls(message: ChatMessage): string[] {
  if (message.recalled) {
    return [];
  }
  const urls = message.images?.length
    ? message.images.map((image) => image.url)
    : message.imageUrl
      ? [message.imageUrl]
      : [];
  return urls.filter((url) => !isOnlineGif(url));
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
