import type { QueryClient } from '@tanstack/react-query';
import { api, fileSrc } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import { CHAT_SENT_IMAGE_BLOB_LIMIT } from '@/lib/chatUploadConstants';
import { threadKeyOf, topicKeyOf } from '@/lib/topicConstants';
import type { ChatMessage } from '@/types';
import {
  isTemp,
  mergeLatest,
  receiveMessage,
  reconcileTemps,
  sentImageAliases,
  settleTemp,
  type MessagesCache,
} from './messageCache';
import { dropEntry, entriesIn } from './outbox';
import { thumbUrlOf } from './photoThumb';
import { clearImageProgress } from './uploadProgress';

/** Cache tin của phòng không còn ai xem được giữ 30 phút rồi tự xóa. */
export const MESSAGES_GC_MS = 30 * 60_000;

// Tin socket tới phòng đang mở trong lúc phòng chưa có cache (lần mở đầu còn đang tải)
const early = new Map<string, ChatMessage[]>();

export function getMessages(queryClient: QueryClient, roomId: string, topicKey?: string) {
  return queryClient.getQueryData<MessagesCache>(queryKeys.messages(roomId, topicKey));
}

/** Sửa cache tin của một phòng; phòng chưa có cache thì bỏ qua. */
export function updateMessages(
  queryClient: QueryClient,
  roomId: string,
  update: (cache: MessagesCache) => MessagesCache,
  topicKey?: string,
) {
  queryClient.setQueryData<MessagesCache>(queryKeys.messages(roomId, topicKey), (old) =>
    old ? update(old) : old,
  );
}

/**
 * queryFn của tin: tải trang mới nhất rồi trộn với cache đọc lúc response về (tin socket, tin tạm chèn trong lúc tải),
 * rồi đối chiếu hộp thư đi: tin đã tới nơi thì bỏ khỏi hộp thư, tin chưa gửi được (kể cả từ trước F5) thì hiện lại.
 */
export async function loadLatest(queryClient: QueryClient, roomId: string, topicKey?: string): Promise<MessagesCache> {
  const page = await api.messages(roomId, undefined, topicKey);
  const key = threadKeyOf(roomId, topicKey);
  const buffered = early.get(key) ?? [];
  early.delete(key);
  const merged = mergeLatest(getMessages(queryClient, roomId, topicKey), page, buffered);
  const entries = entriesIn(roomId).filter((entry) => !topicKey || topicKeyOf(entry.input.topicId) === topicKey);
  const { cache, sent } = reconcileTemps(merged, entries.map((entry) => entry.temp));
  for (const clientId of sent) {
    releaseBlobs(clientId);
    dropEntry(clientId);
  }
  return cache;
}

/** Tin mới tới: phòng có cache thì chèn; phòng đang mở mà chưa có cache thì giữ lại cho lần tải đang chạy. */
export function addIncoming(queryClient: QueryClient, message: ChatMessage, openRoom: boolean, topicKey?: string) {
  if (getMessages(queryClient, message.roomId, topicKey)) {
    updateMessages(queryClient, message.roomId, (cache) => receiveMessage(cache, message), topicKey);
  } else if (openRoom) {
    const key = threadKeyOf(message.roomId, topicKey);
    early.set(key, [...(early.get(key) ?? []), message]);
  }
}

/** Đang chờ thay tin tạm: socket báo trước thì POST lỗi (mất response) cũng không đánh dấu "Gửi lỗi". */
export const arrivedClientIds = new Set<string>();

/** Blob xem trước của từng tin tạm, giải phóng khi đã thay bằng tin thật hoặc khi xóa tin lỗi. */
export const tempBlobs = new Map<string, string[]>();

export function releaseBlobs(clientId: string) {
  for (const url of tempBlobs.get(clientId) ?? []) {
    URL.revokeObjectURL(url);
  }
  tempBlobs.delete(clientId);
  clearImageProgress(clientId);
}

/** URL thật → blob của ảnh mình vừa gửi trong phiên này, để không tải lại chính ảnh đó. Thêm sau ở cuối (Map giữ thứ tự) */
const sentBlobs = new Map<string, string>();

/** src để vẽ ảnh trong khung tin: ảnh mình vừa gửi thì dùng luôn blob đã có trong máy */
export function ownImageSrc(url: string): string {
  return sentBlobs.get(url) ?? fileSrc(url);
}

/** src ảnh nhỏ cho dải/lưới ảnh của phòng: ảnh mình vừa gửi vẫn dùng blob, còn lại dùng ảnh nhỏ nếu có */
export function photoThumbSrc(url: string): string {
  return sentBlobs.get(url) ?? fileSrc(thumbUrlOf(url) ?? url);
}

/** Giữ blob của ảnh vừa gửi (bỏ khỏi danh sách sẽ giải phóng); quá CHAT_SENT_IMAGE_BLOB_LIMIT thì trả blob cũ nhất về URL thật */
function keepSentBlobs(clientId: string, pairs: [string, string][]) {
  const kept = new Set(pairs.map(([, blob]) => blob));
  tempBlobs.set(clientId, (tempBlobs.get(clientId) ?? []).filter((blob) => !kept.has(blob)));
  for (const [url, blob] of pairs) {
    sentBlobs.set(url, blob);
  }
  for (const [url, blob] of sentBlobs) {
    if (sentBlobs.size <= CHAT_SENT_IMAGE_BLOB_LIMIT) {
      break;
    }
    sentBlobs.delete(url);
    URL.revokeObjectURL(blob);
  }
}

/**
 * Thay tin tạm bằng tin thật ngay, không chờ tải lại ảnh: ảnh của tin vẫn vẽ bằng blob cũ (ownImageSrc) nên không nháy.
 * POST và socket cùng gọi được, bên nào xong trước thì thắng.
 */
export function settleSent(queryClient: QueryClient, clientId: string, real: ChatMessage) {
  const topicKey = topicKeyOf(real.topicId);
  const matchesTemp = (item: ChatMessage) => isTemp(item) && item.clientId === clientId;
  const temp = getMessages(queryClient, real.roomId, topicKey)?.items.find(matchesTemp)
    ?? getMessages(queryClient, real.roomId)?.items.find(matchesTemp);
  if (temp) {
    keepSentBlobs(clientId, sentImageAliases(temp, real));
  }
  const settle = (cache: MessagesCache) => settleTemp(cache, clientId, real);
  updateMessages(queryClient, real.roomId, settle, topicKey);
  updateMessages(queryClient, real.roomId, settle);
  releaseBlobs(clientId);
  dropEntry(clientId);
}

/**
 * Socket nối lại: phòng đang mở tải lại trang mới nhất, phòng khác bỏ cache vì đã lỡ sự kiện
 * (trừ phòng còn tin tạm, để tin đang gửi/gửi lỗi không biến mất).
 */
export function refreshAfterReconnect(queryClient: QueryClient, openRoomId: string) {
  queryClient.removeQueries({
    queryKey: queryKeys.allMessages,
    predicate: (query) => {
      const data = query.state.data as MessagesCache | undefined;
      return query.queryKey[1] !== openRoomId && !data?.items.some(isTemp);
    },
  });
  if (openRoomId) {
    void queryClient.invalidateQueries({ queryKey: queryKeys.messages(openRoomId) });
  }
}
