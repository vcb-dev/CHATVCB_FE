/// <reference types="vite/client" />

declare module 'virtual:local-gifs' {
  export type LocalGifItem = {
    id: string;
    url: string;
    preview: string;
    name: string;
    search: string;
    local: true;
  };
  export const LOCAL_GIFS: readonly LocalGifItem[];
}

interface ImportMetaEnv {
  readonly VITE_APP_URL?: string;
  readonly VITE_WEB_URL?: string;
  readonly VITE_WS_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

interface Window {
  chatvcb?: {
    isElectron?: boolean;
    /** Lưu album: chọn thư mục một lần (null = huỷ), lưu từng ảnh vào đó, xong thì trả mã; app cài từ bản cũ không có các hàm này */
    pickSaveFolder?: (message: string) => Promise<{ token: string; name: string } | null>;
    /** Trả tên tệp thật đã lưu (trùng tên thì có thêm " (1)") */
    saveToFolder?: (token: string, filename: string, bytes: Uint8Array) => Promise<string>;
    releaseSaveFolder?: (token: string) => void;
    notify?: (payload: {
      title: string;
      body: string;
      subtitle?: string;
      mentioned?: boolean;
      roomId?: string;
      topicId?: string | null;
    }) => void;
    isWindowFocused?: () => boolean;
    /** Người dùng rời máy (khoá màn hình, máy ngủ, rảnh 5 phút) dù cửa sổ vẫn focus; app cài từ bản cũ không có hàm này */
    isAway?: () => boolean;
    onAwayChange?: (handler: (away: boolean) => void) => () => void;
    onOpenRoom?: (handler: (roomId: string, topicId?: string | null) => void) => () => void;
    /** Số chưa đọc trên icon Dock; app cài từ bản cũ không có hàm này */
    setBadge?: (count: number) => void;
    /** Bật/tắt nảy icon Dock / nháy thanh tác vụ khi có cuộc gọi đến; app cài từ bản cũ không có hàm này */
    callAlert?: (on: boolean) => void;
    /** Deep link chatvcb://login… sau khi đăng nhập Google ở trình duyệt hệ thống; app cài từ bản cũ không có hàm này */
    onLoginCallback?: (handler: (url: string) => void) => () => void;
  };
}
