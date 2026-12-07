import { api } from '@/api/client';

export type LoginCallback = { code?: string; error?: string };

const exchanges = new Map<string, ReturnType<typeof api.googleExchange>>();

function fromParams(params: URLSearchParams): LoginCallback {
  return {
    code: params.get('login_code') || undefined,
    error: params.get('login_error') || undefined,
  };
}

/** BE trả về web bằng ?login_code= / ?login_error=; xóa khỏi thanh địa chỉ để F5 không gửi lại mã đã dùng */
function readWebCallback(): LoginCallback {
  const params = new URLSearchParams(window.location.search);
  const callback = fromParams(params);
  if (callback.code || callback.error) {
    params.delete('login_code');
    params.delete('login_error');
    const search = params.toString();
    window.history.replaceState(
      window.history.state,
      '',
      `${window.location.pathname}${search ? `?${search}` : ''}${window.location.hash}`,
    );
  }
  return callback;
}

// Đọc một lần lúc tải trang, trước khi router/StrictMode đụng tới URL
const webCallback = readWebCallback();
let initialCode = webCallback.code;

/** Lỗi BE gửi kèm khi quay về từ Google (email chưa được cấp quyền...) */
export function initialLoginError() {
  return webCallback.error ?? '';
}

/** Trả mã một lần đúng một lần; lần sau (đăng xuất rồi tải lại phiên) không đổi lại */
export function takeInitialLoginCode() {
  const code = initialCode;
  initialCode = undefined;
  return code;
}

/** Deep link chatvcb://login?login_code=… từ trình duyệt hệ thống (app desktop) */
export function parseDesktopCallback(url: string): LoginCallback {
  try {
    return fromParams(new URL(url).searchParams);
  } catch {
    return { error: 'Liên kết đăng nhập không hợp lệ.' };
  }
}

/** Mã chỉ đổi được một lần; gọi trùng (StrictMode, deep link lặp) dùng chung một request */
export function exchangeLoginCode(code: string) {
  let pending = exchanges.get(code);
  if (!pending) {
    pending = api.googleExchange(code);
    exchanges.set(code, pending);
  }
  return pending;
}

export function isDesktopApp() {
  return Boolean(window.chatvcb?.isElectron);
}

export function startGoogleLogin() {
  if (isDesktopApp()) {
    // electron/main.cjs mở URL ngoài bằng trình duyệt hệ thống: Google chặn đăng nhập trong cửa sổ Electron
    window.open(api.googleLoginUrl('desktop'), '_blank');
    return;
  }
  window.location.assign(api.googleLoginUrl('web'));
}
