import { dropPushSubscription, pushActive, syncPushSubscription } from './push';
import { isIos, isStandalone, swSupported } from './pwa';
import { PUSH_BADGE, PUSH_ICON } from './pwaConstants';
import { clearTabAlert, flashTabAlert } from './tabBadge';

const STORAGE_KEY = 'chatvcb.notify';

export function isChatVisible() {
  if (document.visibilityState !== 'visible') {
    return false;
  }
  // App Mac: khoá màn hình / rảnh lâu thì không tính là đang xem dù cửa sổ vẫn focus
  if (window.chatvcb?.isAway?.()) {
    return false;
  }
  if (window.chatvcb?.isWindowFocused) {
    return window.chatvcb.isWindowFocused();
  }
  return document.hasFocus();
}

export function notifyEnabled() {
  return localStorage.getItem(STORAGE_KEY) !== '0';
}

export function setNotifyEnabled(on: boolean) {
  localStorage.setItem(STORAGE_KEY, on ? '1' : '0');
  if (on) {
    void requestNotifyPermission();
  }
}

/** Hộp xin quyền đang mở: lần gọi thứ hai (lần chạm đầu tiên + công tắc trong menu) dùng chung, không mở hộp nữa */
let asking: Promise<NotificationPermission> | null = null;

export async function requestNotifyPermission() {
  if (!notifyEnabled()) {
    return 'denied';
  }
  if (window.chatvcb?.isElectron) {
    return 'granted';
  }
  if (typeof Notification === 'undefined') {
    return 'denied';
  }
  if (Notification.permission === 'granted' || Notification.permission === 'denied') {
    return Notification.permission;
  }
  asking ??= Notification.requestPermission().finally(() => {
    asking = null;
  });
  return asking;
}

/** Công tắc "Thông báo tin nhắn" bật khi người dùng bật VÀ trình duyệt đã cho phép (Electron: quyền do macOS giữ) */
export function notifyGranted() {
  if (!notifyEnabled()) {
    return false;
  }
  if (window.chatvcb?.isElectron) {
    return true;
  }
  return typeof Notification !== 'undefined' && Notification.permission === 'granted';
}

/**
 * Bật/tắt từ công tắc hoặc nút "Bật thông báo". Phải gọi thẳng trong sự kiện bấm: Safari/iOS chỉ cho xin quyền
 * trong lần chạm của người dùng (requestPermission chạy đồng bộ trước lần await đầu). Trả trạng thái sau cùng.
 */
export async function toggleNotify(on: boolean): Promise<boolean> {
  if (!on) {
    setNotifyEnabled(false);
    void dropPushSubscription();
    return false;
  }
  localStorage.setItem(STORAGE_KEY, '1');
  const status = await requestNotifyPermission();
  if (status !== 'granted') {
    return false;
  }
  void syncPushSubscription();
  return true;
}

/**
 * Quyền thông báo của trình duyệt mà NotifyPrompt cần lo: `default` thì hỏi ở lần chạm đầu tiên, `denied` thì nhắc
 * cách bật lại mỗi lần vào. `null`: không cần lo (app Mac giữ quyền ở macOS, trình duyệt không có thông báo,
 * hoặc người dùng đã tắt "Thông báo tin nhắn" trong menu).
 */
export function browserNotifyPermission(): NotificationPermission | null {
  if (window.chatvcb?.isElectron || typeof Notification === 'undefined' || !notifyEnabled()) {
    return null;
  }
  return Notification.permission;
}

/**
 * Các bước bật lại thông báo đã bị chặn, theo thiết bị / trình duyệt đang dùng. Trang web không mở lại được hộp
 * xin quyền khi đã chặn (requestPermission trả `denied` ngay), người dùng phải tự đổi trong cài đặt.
 */
export function blockedNotifySteps(): string[] {
  const ua = navigator.userAgent;
  const host = window.location.host;
  if (isIos()) {
    return ['Mở Cài đặt của iPhone → Thông báo → CHATVCB', 'Bật "Cho phép thông báo" rồi quay lại app'];
  }
  if (/Android/.test(ua)) {
    return [
      isStandalone()
        ? 'Nhấn giữ icon CHATVCB → Thông tin ứng dụng → Thông báo → bật'
        : `Chrome ⋮ → Cài đặt → Cài đặt trang web → Thông báo → ${host} → Cho phép`,
      'Quay lại app',
    ];
  }
  const mac = /Macintosh/.test(ua);
  if (/Firefox\//.test(ua)) {
    return ['Bấm biểu tượng ổ khoá cạnh thanh địa chỉ', 'Xoá dòng "Gửi thông báo: Đã chặn" (dấu ×) rồi tải lại trang'];
  }
  if (mac && !('userAgentData' in navigator)) {
    return [
      `Safari → Cài đặt → Trang web → Thông báo → ${host} → Cho phép`,
      'Kiểm thêm Cài đặt hệ thống → Thông báo → Safari → bật "Cho phép thông báo"',
    ];
  }
  // Chrome, Edge, Cốc Cốc, Opera: site permission is per site, so it also covers the installed app window
  return [
    isStandalone()
      ? `Mở ${host} trong trình duyệt, bấm biểu tượng bên trái thanh địa chỉ`
      : 'Bấm biểu tượng bên trái thanh địa chỉ',
    'Thông báo → Cho phép, rồi quay lại app',
    mac
      ? 'Vẫn không thấy thông báo: Cài đặt hệ thống → Thông báo → Google Chrome (hoặc CHATVCB nếu đã cài app) → bật'
      : 'Vẫn không thấy thông báo: Cài đặt Windows → Hệ thống → Thông báo → bật cho trình duyệt',
  ];
}

async function showSystemNotification(
  title: string,
  options: NotificationOptions,
  onOpen?: () => void,
) {
  try {
    const registration = swSupported() ? await navigator.serviceWorker.getRegistration() : undefined;
    if (registration?.active) {
      // Android Chrome cấm `new Notification()`: hiện qua SW; bấm vào thì SW gửi chatvcb:open-room về trang
      await registration.showNotification(title, {
        ...options,
        icon: PUSH_ICON,
        badge: PUSH_BADGE,
      });
      return;
    }
    const toast = new Notification(title, options);
    toast.onclick = () => {
      window.focus();
      onOpen?.();
      toast.close();
    };
  } catch {
    // trình duyệt/OS chặn notification
  }
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function mentionHtml(text: string) {
  return escapeHtml(text).replace(
    /(@[A-Za-z0-9._-]+)/g,
    '<span class="mention">$1</span>',
  );
}

function showMentionBanner(title: string, subtitle: string, body: string, onOpen?: () => void) {
  let host = document.getElementById('chatvcb-mention-toast');
  if (!host) {
    host = document.createElement('div');
    host.id = 'chatvcb-mention-toast';
    document.body.appendChild(host);
  }
  host.innerHTML = `<strong>${escapeHtml(title)}${subtitle ? ` · ${escapeHtml(subtitle)}` : ''}</strong><p>${mentionHtml(body)}</p>`;
  host.classList.add('show');
  window.clearTimeout(Number(host.dataset.timer));
  host.dataset.timer = String(
    window.setTimeout(() => host.classList.remove('show'), 5000),
  );
  host.onclick = () => {
    window.focus();
    onOpen?.();
    host.classList.remove('show');
  };
}

export function notifyIncoming(input: {
  title: string;
  body: string;
  subtitle?: string;
  mentioned?: boolean;
  tag: string;
  roomId?: string;
  topicId?: string | null;
  onOpen?: () => void;
}) {
  if (!notifyEnabled()) {
    return;
  }
  const title = input.title.trim() || 'CHATVCB';
  const body = input.body.trim() || 'Tin nhắn mới';
  const subtitle = input.subtitle?.trim() || '';
  if (!isChatVisible()) {
    flashTabAlert(input.mentioned ? `${title} đã tag bạn` : `${title}: ${body.slice(0, 40)}`);
  }

  if (input.mentioned) {
    showMentionBanner(title, subtitle, body, input.onOpen);
  }

  if (window.chatvcb?.notify) {
    window.chatvcb.notify({
      title,
      subtitle,
      body: body.slice(0, 240),
      mentioned: Boolean(input.mentioned),
      roomId: input.roomId,
      topicId: input.topicId,
    });
    return;
  }

  // Máy này nhận Web Push: tab đã ẩn/mất focus nên BE gửi push và SW hiện thông báo, trang không báo trùng
  if (pushActive()) {
    return;
  }
  if (typeof Notification === 'undefined') {
    return;
  }
  const background = document.hidden || !document.hasFocus();
  if (!background || Notification.permission !== 'granted') {
    return;
  }
  void showSystemNotification(
    input.mentioned ? `${title} đã tag bạn` : title,
    {
      body: subtitle ? `${subtitle}\n${body}`.slice(0, 240) : body.slice(0, 240),
      tag: `chatvcb-${input.tag}`,
      silent: false,
      data: { roomId: input.roomId ?? null, topicId: input.topicId },
    },
    input.onOpen,
  );
}

export function restoreTitle() {
  clearTabAlert();
}
