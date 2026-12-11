import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, type Dispatch, type SetStateAction } from 'react';
import { uploadChatFile } from '@/api/chatFileUpload';
import { uploadChatImage } from '@/api/chatImageUpload';
import { api } from '@/api/client';
import { MESSAGE_CONTENT_MAX } from '@/lib/messageContentConstants';
import { TOPIC_GENERAL_KEY, topicKeyOf } from '@/lib/topicConstants';
import type { ChatMessage, Room, User } from '@/types';
import { buildTempMessage, markTempFailed, removeTemp, upsertTemp } from '../utils/messageCache';
import {
  arrivedClientIds,
  releaseBlobs,
  settleSent,
  tempBlobs,
  updateMessages,
} from '../utils/messageStore';
import { dropEntry, getEntry, openOutbox, putEntry, setFailed, type SendInput } from '../utils/outbox';
import { isDirectRoom, previewOf, upsertRoom } from '../utils/rooms';
import { imageUploadKey, setUploadProgress } from '../utils/uploadProgress';
import { SEND_TIMEOUT_MS, sendErrorText, shouldRetrySend, splitLongMessage } from '../utils/sendPolicy';

export type { SendInput } from '../utils/outbox';

type SendVars = { clientId: string; roomId: string; topicKey?: string; input: SendInput; temp: ChatMessage };

function newClientId() {
  // randomUUID chỉ có trong secure context (mở Vite qua IP LAN thì không có)
  return crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

async function deliver({ clientId, roomId, input }: SendVars): Promise<ChatMessage> {
  // Id đã tải lên nằm trong hộp thư đi: "Thử lại" (kể cả sau F5) không tải lại phần đã lên
  const job = getEntry(clientId)?.uploads ?? { uploaded: [] };
  const imageIds: string[] = [];
  const images = input.images ?? [];
  // Ảnh đã có id (chọn từ bộ sưu tập, hoặc đã lên ở lần thử trước) hiện xong ngay; còn lại chờ tới lượt
  images.forEach((image, index) =>
    setUploadProgress(imageUploadKey(clientId, index), image.imageId || job.uploaded[index] ? 100 : null),
  );
  // Tải lần lượt theo thứ tự: ảnh 1 xong mới tới ảnh 2, mỗi ô ảnh hiện % của riêng nó
  for (const [index, image] of images.entries()) {
    if (image.imageId) {
      imageIds.push(image.imageId);
      continue;
    }
    if (!job.uploaded[index] && image.file) {
      const key = imageUploadKey(clientId, index);
      setUploadProgress(key, 0);
      const uploaded = await uploadChatImage(roomId, image.file, (percent) => setUploadProgress(key, percent));
      job.uploaded[index] = uploaded.id;
    }
    imageIds.push(job.uploaded[index]);
  }
  if (input.gifUrl) {
    job.uploaded[0] ??= (await api.attachRemoteImage(roomId, input.gifUrl)).id;
    imageIds.push(job.uploaded[0]);
  }
  if (input.file && !job.fileId) {
    const { blob, name, voice } = input.file;
    try {
      const uploaded = voice
        ? await api.uploadVoice(roomId, blob, name)
        : await uploadChatFile(roomId, blob as File, (percent) => setUploadProgress(clientId, percent));
      job.fileId = uploaded.id;
    } finally {
      setUploadProgress(clientId, null);
    }
  }
  return api.sendMessage(
    roomId,
    input.content,
    imageIds.length === 1 ? imageIds[0] : undefined,
    input.replyTo?.id,
    job.fileId,
    imageIds.length > 1 ? imageIds : undefined,
    input.rich,
    clientId,
    AbortSignal.timeout(SEND_TIMEOUT_MS),
    { expiresInSec: input.expiresInSec, viewOnce: input.viewOnce, topicId: input.topicId },
  );
}

/**
 * Gửi tin hiện ngay: chèn tin tạm vào cache đúng phòng, gửi lần lượt theo phòng
 * (`scope`), xong thì thay bằng tin thật, lỗi thì để "Gửi lỗi · Thử lại | Xóa".
 * Rớt kết nối thì tự gửi lại (BE trả tin cũ khi trùng clientId nên không ra tin đôi);
 * mất mạng thì mutation tạm dừng và gửi tiếp khi có mạng lại.
 */
export function useSendMessage({
  user,
  roomId,
  topicKey,
  setRooms,
  markMessageRead,
}: {
  user: User;
  roomId: string;
  topicKey?: string;
  setRooms: Dispatch<SetStateAction<Room[]>>;
  markMessageRead: (message?: ChatMessage, targetRoomId?: string) => void;
}) {
  const queryClient = useQueryClient();

  useEffect(() => {
    openOutbox(user.id);
  }, [user.id]);

  const showInRoomList = useCallback(
    (message: ChatMessage) => {
      setRooms((current) => {
        const target = current.find((r) => r.id === message.roomId);
        if (!target || target.isForum) {
          return current;
        }
        return upsertRoom(current, {
          ...target,
          lastMessagePreview: previewOf(message, user.id, isDirectRoom(target)),
          updatedAt: message.createdAt,
        });
      });
    },
    [setRooms, user.id],
  );

  const mutation = useMutation({
    scope: { id: `send:${roomId}` },
    mutationFn: deliver,
    retry: shouldRetrySend,
    onMutate: (vars: SendVars) => {
      updateMessages(queryClient, vars.roomId, (cache) => upsertTemp(cache, vars.temp), vars.topicKey);
      setFailed(vars.clientId, null);
      showInRoomList(vars.temp);
    },
    onSuccess: (real, vars) => {
      void settleSent(queryClient, vars.clientId, real);
      showInRoomList(real);
      markMessageRead(real, real.roomId);
    },
    onError: (err, vars) => {
      if (arrivedClientIds.delete(vars.clientId)) {
        // Socket đã báo tin tới nơi, chỉ mất response của POST
        dropEntry(vars.clientId);
        return;
      }
      const reason = sendErrorText(err);
      updateMessages(queryClient, vars.roomId, (cache) => markTempFailed(cache, vars.clientId, reason), vars.topicKey);
      setFailed(vars.clientId, reason);
    },
    onSettled: (_data, _err, vars) => {
      arrivedClientIds.delete(vars.clientId);
    },
  });
  const { mutate } = mutation;

  const enqueue = useCallback(
    (input: SendInput, targetRoomId: string, targetTopicKey: string | undefined) => {
      const clientId = newClientId();
      const topicId = targetTopicKey === TOPIC_GENERAL_KEY ? undefined : targetTopicKey;
      const payload = { ...input, topicId };
      const blobs: string[] = [];
      const images = input.images ?? [];
      for (const image of images) {
        if (image.preview.startsWith('blob:')) {
          blobs.push(image.preview);
        }
      }
      let file: Parameters<typeof buildTempMessage>[0]['file'];
      if (input.file) {
        const url = URL.createObjectURL(input.file.blob);
        blobs.push(url);
        file = {
          url,
          name: input.file.name,
          sizeBytes: input.file.blob.size,
          // Tin thoại nhận ra bằng mime audio/*
          mimeType: input.file.blob.type || (input.file.voice ? 'audio/webm' : 'application/octet-stream'),
        };
      }
      const temp = buildTempMessage({
        clientId,
        roomId: targetRoomId,
        topicId,
        user,
        content: input.content,
        replyTo: input.replyTo,
        rich: input.rich,
        imageUrl: images.length === 1 ? images[0].preview : input.gifUrl,
        images:
          images.length > 1
            ? images.map((image, index) => ({ id: `${clientId}-${index}`, url: image.preview }))
            : undefined,
        file,
        // Tin tạm đếm ngược theo giờ máy; tin thật thay vào mang mốc của BE
        expiresAt: input.expiresInSec
          ? new Date(Date.now() + input.expiresInSec * 1000).toISOString()
          : undefined,
        mentionNames: input.mentionNames,
      });
      tempBlobs.set(clientId, blobs);
      putEntry({ clientId, roomId: targetRoomId, input: payload, temp, uploads: { uploaded: [] }, failed: false });
      mutate({ clientId, roomId: targetRoomId, topicKey: targetTopicKey, input: payload, temp });
    },
    [mutate, user],
  );

  const send = useCallback(
    // toRoomId: send into a room other than the open one (note reply into the 1-1 chat); no topic there
    (input: SendInput, toRoomId?: string) => {
      const targetRoomId = toRoomId ?? roomId;
      if (targetRoomId) {
        enqueue(input, targetRoomId, toRoomId ? undefined : topicKey);
      }
    },
    [enqueue, roomId, topicKey],
  );

  const discard = useCallback(
    (message: ChatMessage) => {
      const clientId = message.clientId;
      if (!clientId) {
        return;
      }
      updateMessages(queryClient, message.roomId, (cache) => removeTemp(cache, clientId));
      updateMessages(queryClient, message.roomId, (cache) => removeTemp(cache, clientId), topicKeyOf(message.topicId));
      releaseBlobs(clientId);
      dropEntry(clientId);
    },
    [queryClient],
  );

  const retry = useCallback(
    (message: ChatMessage) => {
      const entry = message.clientId ? getEntry(message.clientId) : undefined;
      if (!entry) {
        return;
      }
      const entryTopicKey = topicKey ? topicKeyOf(entry.input.topicId) : undefined;
      const parts = splitLongMessage(entry.input.content, MESSAGE_CONTENT_MAX);
      if (parts.length > 1) {
        // Saved before long text was split (the outbox survives reloads). The BE always rejected it,
        // so it was never stored: resend as new messages, the first part keeps the reply and attachments.
        // Its image previews live on in the new message, so discard must not revoke them.
        const reused = new Set((entry.input.images ?? []).map((image) => image.preview));
        tempBlobs.set(entry.clientId, (tempBlobs.get(entry.clientId) ?? []).filter((url) => !reused.has(url)));
        discard(message);
        const { expiresInSec, mentionNames } = entry.input;
        parts.forEach((content, index) =>
          enqueue(
            index === 0 ? { ...entry.input, content } : { content, replyTo: null, expiresInSec, mentionNames },
            entry.roomId,
            entryTopicKey,
          ),
        );
        return;
      }
      mutate({
        clientId: entry.clientId,
        roomId: entry.roomId,
        topicKey: entryTopicKey,
        input: entry.input,
        temp: entry.temp,
      });
    },
    [discard, enqueue, mutate, topicKey],
  );

  return { send, retry, discard };
}
