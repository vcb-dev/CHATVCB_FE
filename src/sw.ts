/// <reference lib="webworker" />
// Service Worker của bản web (PWA). vite-plugin-pwa build file này thành /sw.js và chèn danh sách precache.
// Kiểu chạy bằng tsconfig.sw.json (lib WebWorker), tách khỏi tsconfig chính (lib DOM).
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import type { PushCallAction, PushPayload } from './lib/pushPayload';
import { TOPIC_GENERAL_KEY, TOPIC_PARAM } from './lib/topicConstants';
import {
  ANSWER_CALL_MESSAGE,
  ANSWER_CALL_PARAM,
  CALL_ANSWER_ACTION,
  CALL_DECLINE_ACTION,
  OPEN_ROOM_MESSAGE,
  OPEN_SPACE_ISSUE_MESSAGE,
  PUSH_BADGE,
  PUSH_ICON,
} from './lib/pwaConstants';
import { ISSUE_PARAM, SPACE_PARAM, SPACES_WORKSPACE, WORKSPACE_PARAM } from './lib/spacesConstants';

declare const self: ServiceWorkerGlobalScope;

// tsconfig.sw.json không nạp vite/client; Vite vẫn thay import.meta.env lúc build SW
declare global {
  interface ImportMeta {
    readonly env: { readonly VITE_APP_URL?: string };
  }
}

/** Giống API_URL của app (src/api/session.ts): prod là /api cùng origin (rewrite Vercel), local là BE tuyệt đối */
const API_URL = (import.meta.env.VITE_APP_URL ?? '/api').replace(/\/$/, '');

// lib WebWorker của TS chưa có `actions` (chỉ Chromium + Firefox hỗ trợ; Safari/iOS bỏ qua)
type FullNotificationOptions = NotificationOptions & {
  actions?: { action: string; title: string }[];
};

type NotificationData = {
  /** Tag BE gửi (`room-<id>` / `call-<id>`); tag thật của thông báo có thêm hậu tố, xem showPush */
  group?: string;
  roomId?: string | null;
  topicId?: string | null;
  call?: PushCallAction | null;
  space?: PushPayload['space'] | null;
} | null;

// Chỉ vỏ app (JS/CSS/HTML/font/icon); dữ liệu luôn lấy từ mạng
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

// Mọi trang của app là index.html, trừ /api: đăng nhập Google (/api/auth/google/start),
// kết nối Gmail/Facebook/Drive… là chuyển hẳn trang tới BE qua rewrite của Vercel, trả index.html là hỏng đăng nhập.
registerRoute(
  new NavigationRoute(createHandlerBoundToURL('index.html'), {
    denylist: [/^\/api(\/|$)/],
  }),
);

// Nút "Tải lại" của thông báo có bản mới (workbox-window gửi khi người dùng đồng ý)
self.addEventListener('message', (event) => {
  if ((event.data as { type?: string } | null)?.type === 'SKIP_WAITING') {
    void self.skipWaiting();
  }
});

type BadgeNavigator = WorkerNavigator & { setAppBadge?: (count?: number) => Promise<void> };

function readPayload(event: PushEvent): PushPayload {
  try {
    return (event.data?.json() as PushPayload | undefined) ?? { title: '', body: '' };
  } catch {
    return { title: '', body: event.data?.text() ?? '' };
  }
}

let pushSeq = 0;

/**
 * Chrome on macOS uses the tag as the system notification id, and macOS shows a notification whose id
 * is still in Notification Center as a silent update: no banner, no sound, `renotify` is ignored.
 * So a loud push closes the earlier one of its group and shows itself under a fresh tag (still one
 * entry per room); a silent push (call stopped ringing) reuses the old tag to update it quietly.
 */
async function showPush(title: string, group: string, options: FullNotificationOptions) {
  const previous = (await self.registration.getNotifications()).filter(
    // `n.tag === group`: notifications shown by the SW version before this one
    (n) => (n.data as NotificationData)?.group === group || n.tag === group,
  );
  // Queued pushes can arrive in the same millisecond (e.g. after the machine wakes up)
  const tag = options.silent ? (previous[0]?.tag ?? group) : `${group}#${Date.now()}-${++pushSeq}`;
  previous.forEach((n) => {
    if (n.tag !== tag) n.close();
  });
  await self.registration.showNotification(title, { ...options, tag });
}

// Push luôn phải hiện thông báo (userVisibleOnly): iOS thu hồi đăng ký nếu push mà không hiện gì.
// Việc "đang xem thì không báo" do BE quyết trước khi gửi.
self.addEventListener('push', (event) => {
  const data = readPayload(event);
  const silent = Boolean(data.silent);
  const group = data.tag || 'chatvcb';
  const options: FullNotificationOptions = {
    body: data.body || 'Tin nhắn mới',
    silent,
    icon: PUSH_ICON,
    badge: PUSH_BADGE,
    requireInteraction: Boolean(data.requireInteraction),
    data: {
      group,
      roomId: data.roomId ?? null,
      topicId: data.topicId,
      call: data.call ?? null,
      space: data.space ?? null,
    } satisfies NotificationData,
    actions: data.call
      ? [
          { action: CALL_ANSWER_ACTION, title: 'Nghe' },
          { action: CALL_DECLINE_ACTION, title: 'Từ chối' },
        ]
      : undefined,
  };
  const nav = self.navigator as BadgeNavigator;
  event.waitUntil(
    Promise.all([
      showPush(data.title || 'CHATVCB', group, options),
      // Không có số chính xác ở đây: chấm trên icon; mở app thì tabBadge đặt lại đúng số
      silent ? undefined : nav.setAppBadge?.().catch(() => undefined),
    ]),
  );
});

/** "Từ chối" mà không mở app: gửi lại mã BE đã ký. Không kèm cookie nên CSRF không chặn, quyền nằm ở mã. */
async function declineCall(call: PushCallAction) {
  try {
    await fetch(`${API_URL}/push/call-reject`, {
      method: 'POST',
      credentials: 'omit',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ callId: call.id, userId: call.userId, exp: call.exp, sig: call.sig }),
    });
  } catch {
    // Mất mạng: chuông bên kia tự hết sau 35 giây
  }
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data as NotificationData;
  const roomId = data?.roomId ?? '';
  const topicId = data?.topicId;
  const call = data?.call ?? null;
  const space = data?.space ?? null;
  if (call && event.action === CALL_DECLINE_ACTION) {
    event.waitUntil(declineCall(call));
    return;
  }
  const answerId = call && event.action === CALL_ANSWER_ACTION ? call.id : '';
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const open = windows.find((client) => new URL(client.url).origin === self.location.origin);
      if (open) {
        await open.focus();
        if (roomId) {
          open.postMessage({ type: OPEN_ROOM_MESSAGE, roomId, topicId });
        }
        if (answerId) {
          open.postMessage({ type: ANSWER_CALL_MESSAGE, callId: answerId });
        }
        if (space) {
          open.postMessage({ type: OPEN_SPACE_ISSUE_MESSAGE, spaceId: space.spaceId, issueId: space.issueId });
        }
        return;
      }
      // Spaces assignment with the app closed: SpacesPage reads ?space=&issue= on load
      if (space) {
        const spaceParams = new URLSearchParams({
          [WORKSPACE_PARAM]: SPACES_WORKSPACE,
          [SPACE_PARAM]: space.spaceId,
          [ISSUE_PARAM]: space.issueId,
        });
        await self.clients.openWindow(`/?${spaceParams.toString()}`);
        return;
      }
      // App đã đóng: mở lại với ?room= để ChatPage mở đúng hội thoại sau khi tải danh sách phòng,
      // thêm ?answer= thì useChatCall tự nghe máy khi BE gửi lại tín hiệu đổ chuông
      const params = new URLSearchParams();
      if (roomId) {
        params.set('room', roomId);
        if (topicId !== undefined) params.set(TOPIC_PARAM, topicId ?? TOPIC_GENERAL_KEY);
      }
      if (answerId) {
        params.set(ANSWER_CALL_PARAM, answerId);
      }
      const search = params.toString();
      await self.clients.openWindow(search ? `/?${search}` : '/');
    })(),
  );
});
