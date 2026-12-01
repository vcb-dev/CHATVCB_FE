import { useCallback, useEffect, useRef, type RefObject } from 'react';
import {
  MESSAGE_GHOST_CLICK_MS,
  MESSAGE_HAPTIC_MS,
  MESSAGE_LONG_PRESS_MS,
  MESSAGE_SWIPE_BACK_MS,
  MESSAGE_SWIPE_DIRECTION_RATIO,
  MESSAGE_SWIPE_EDGE_GUARD_PX,
  MESSAGE_SWIPE_MAX_PX,
  MESSAGE_SWIPE_REPLY_PX,
  MESSAGE_SWIPE_RESIST,
  MESSAGE_TOUCH_SLOP_PX,
} from '@/lib/messageGestureConstants';

type Options = {
  /** Tắt khi đang chọn nhiều tin hoặc phòng đang nạp. */
  enabled: boolean;
  /** Tin này có trả lời được không (tin đã thu hồi thì không), hỏi lúc bắt đầu vuốt. */
  canReply: (messageId: string) => boolean;
  /** Vuốt phải qua ngưỡng rồi thả ra. */
  onSwipeReply: (messageId: string) => void;
  /** Nhấn giữ đủ lâu; `row` là dòng tin (.row) để vẽ bản xem trước trong bảng thao tác. */
  onLongPress: (messageId: string, row: HTMLElement) => void;
};

type Press = {
  pointerId: number;
  x: number;
  y: number;
  row: HTMLElement;
  id: string;
  /** pending: chưa rõ là chạm, giữ, vuốt hay cuộn; swipe: đang kéo tin; pressed: đã mở bảng. */
  mode: 'pending' | 'swipe' | 'pressed';
  ready: boolean;
  timer: number;
};

// Dòng tin thật (tin tạm đang gửi / gửi lỗi chưa có id nên không có thao tác)
const ROW = '.row[id^="msg-"]:not(.send-sending):not(.send-failed)';
// Phần trong tin tự xử lý chạm/kéo: không bắt cử chỉ khi ngón tay đặt ở đó
const OWN_TOUCH = 'input, textarea, select, [contenteditable="true"], .msg-hover-bar';

function swipeOffset(dx: number) {
  if (dx <= 0) {
    return 0;
  }
  const eased =
    dx <= MESSAGE_SWIPE_REPLY_PX
      ? dx
      : MESSAGE_SWIPE_REPLY_PX + (dx - MESSAGE_SWIPE_REPLY_PX) * MESSAGE_SWIPE_RESIST;
  return Math.min(MESSAGE_SWIPE_MAX_PX, eased);
}

function buzz() {
  try {
    navigator.vibrate?.(MESSAGE_HAPTIC_MS);
  } catch {
    // iOS không có rung qua web
  }
}

function releaseRow(row: HTMLElement) {
  row.classList.remove('swiping', 'swipe-ready');
  row.style.removeProperty('--swipe-x');
  row.style.removeProperty('--swipe-p');
}

/**
 * Cử chỉ chạm cho khung tin (điện thoại / PWA, chỉ với ngón tay; chuột giữ nguyên hover + chuột phải):
 * vuốt phải một tin để trả lời, nhấn giữ để mở bảng thao tác.
 * Gắn một lần trên khung danh sách rồi tìm dòng tin theo vị trí chạm, để MessageRow (đã memo) không phải đổi gì.
 * Trả về `canTap()`: ngón tay nhấn giữ đã nhả đủ lâu chưa, để bảng vừa mở bỏ qua cú click "ma" của chính lần nhấn
 * giữ đó (iOS tự sinh click ngay chỗ nhả tay, có khi trúng nút "Thu hồi" của bảng vừa trượt lên dưới ngón tay).
 */
export function useMessageGestures(listRef: RefObject<HTMLElement | null>, options: Options) {
  const latest = useRef(options);
  latest.current = options;
  // Có ngón tay nào đang chạm màn hình không (để nhận ra contextmenu do nhấn giữ trên Android)
  const touch = useRef({ down: false, releasedAt: 0 });
  // Ngón tay đã nhấn giữ mở bảng: nhả ra mới tính là bấm được nút trong bảng
  const opener = useRef({ pointerId: -1, holding: false, releasedAt: 0 });

  // Theo dõi ngón tay trên cả trang: bảng thao tác mở ra ngay dưới ngón đang giữ
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        touch.current.down = true;
      }
    };
    const onUp = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        touch.current.down = false;
        touch.current.releasedAt = performance.now();
      }
      if (opener.current.holding && e.pointerId === opener.current.pointerId) {
        opener.current.holding = false;
        opener.current.releasedAt = performance.now();
      }
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('pointercancel', onUp, true);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('pointerup', onUp, true);
      window.removeEventListener('pointercancel', onUp, true);
    };
  }, []);

  useEffect(() => {
    const list = listRef.current;
    if (!list) {
      return;
    }
    let press: Press | null = null;
    // Click sinh ra sau khi giữ/vuốt không được mở ảnh, mở hộp "Đã xem"... của tin dưới ngón tay
    let swallowClickUntil = 0;

    const snapBack = (row: HTMLElement) => {
      releaseRow(row);
      row.classList.add('swipe-back');
      window.setTimeout(() => row.classList.remove('swipe-back'), MESSAGE_SWIPE_BACK_MS + 40);
    };

    const cancel = () => {
      if (!press) {
        return;
      }
      window.clearTimeout(press.timer);
      if (press.mode === 'swipe') {
        snapBack(press.row);
      }
      press = null;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') {
        return;
      }
      // Ngón thứ hai (chụm/zoom) huỷ cử chỉ đang làm
      if (!e.isPrimary || !latest.current.enabled) {
        cancel();
        return;
      }
      const target = e.target as Element | null;
      const row = target?.closest<HTMLElement>(ROW);
      if (!row || !list.contains(row) || target?.closest(OWN_TOUCH)) {
        return;
      }
      const id = row.id.slice('msg-'.length);
      const current: Press = {
        pointerId: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        row,
        id,
        mode: 'pending',
        ready: false,
        timer: 0,
      };
      current.timer = window.setTimeout(() => {
        if (press !== current || current.mode !== 'pending') {
          return;
        }
        current.mode = 'pressed';
        swallowClickUntil = Number.POSITIVE_INFINITY;
        opener.current = { pointerId: current.pointerId, holding: true, releasedAt: 0 };
        buzz();
        latest.current.onLongPress(id, row);
      }, MESSAGE_LONG_PRESS_MS);
      press = current;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!press || e.pointerId !== press.pointerId) {
        return;
      }
      const dx = e.clientX - press.x;
      const dy = e.clientY - press.y;
      if (press.mode === 'pending') {
        if (Math.abs(dx) < MESSAGE_TOUCH_SLOP_PX && Math.abs(dy) < MESSAGE_TOUCH_SLOP_PX) {
          return;
        }
        window.clearTimeout(press.timer);
        const rightward = dx > 0 && Math.abs(dx) > Math.abs(dy) * MESSAGE_SWIPE_DIRECTION_RATIO;
        if (!rightward || press.x < MESSAGE_SWIPE_EDGE_GUARD_PX || !latest.current.canReply(press.id)) {
          // Cuộn danh sách, vuốt trái hoặc vuốt Back từ mép màn hình: để trình duyệt lo
          press = null;
          return;
        }
        press.mode = 'swipe';
      }
      if (press.mode !== 'swipe') {
        return;
      }
      const offset = swipeOffset(dx);
      // Thêm lại mỗi lần: React có thể ghi đè className của dòng khi tin cập nhật giữa chừng
      press.row.classList.add('swiping');
      press.row.style.setProperty('--swipe-x', `${offset}px`);
      press.row.style.setProperty('--swipe-p', String(Math.min(1, offset / MESSAGE_SWIPE_REPLY_PX)));
      const ready = dx >= MESSAGE_SWIPE_REPLY_PX;
      if (ready !== press.ready) {
        press.ready = ready;
        press.row.classList.toggle('swipe-ready', ready);
        if (ready) {
          buzz();
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!press || e.pointerId !== press.pointerId) {
        return;
      }
      const done = press;
      press = null;
      window.clearTimeout(done.timer);
      if (done.mode === 'pending') {
        return;
      }
      swallowClickUntil = performance.now() + MESSAGE_GHOST_CLICK_MS;
      if (done.mode === 'swipe') {
        snapBack(done.row);
        if (done.ready) {
          latest.current.onSwipeReply(done.id);
        }
      }
    };

    const onPointerCancel = (e: PointerEvent) => {
      if (!press || e.pointerId !== press.pointerId) {
        return;
      }
      if (press.mode === 'pressed') {
        swallowClickUntil = performance.now() + MESSAGE_GHOST_CLICK_MS;
        press = null;
        return;
      }
      cancel();
    };

    // iOS: đang kéo tin thì khoá cuộn dọc, để tin không vừa trượt ngang vừa trôi lên xuống
    const onTouchMove = (e: TouchEvent) => {
      if (press?.mode === 'swipe' && e.cancelable) {
        e.preventDefault();
      }
    };

    const onClick = (e: MouseEvent) => {
      if (performance.now() < swallowClickUntil) {
        e.preventDefault();
        e.stopPropagation();
        swallowClickUntil = 0;
      }
    };

    // Android phát contextmenu khi nhấn giữ: chặn menu chuột phải của máy tính (Dropdown) và menu "Tải ảnh" của hệ thống
    const onContextMenu = (e: MouseEvent) => {
      const byTouch =
        (e as PointerEvent).pointerType === 'touch' ||
        touch.current.down ||
        performance.now() - touch.current.releasedAt < MESSAGE_GHOST_CLICK_MS;
      if (byTouch) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    list.addEventListener('pointerdown', onPointerDown);
    list.addEventListener('pointermove', onPointerMove);
    list.addEventListener('pointerup', onPointerUp);
    list.addEventListener('pointercancel', onPointerCancel);
    list.addEventListener('touchmove', onTouchMove, { passive: false });
    list.addEventListener('click', onClick, true);
    list.addEventListener('contextmenu', onContextMenu, true);
    return () => {
      cancel();
      list.removeEventListener('pointerdown', onPointerDown);
      list.removeEventListener('pointermove', onPointerMove);
      list.removeEventListener('pointerup', onPointerUp);
      list.removeEventListener('pointercancel', onPointerCancel);
      list.removeEventListener('touchmove', onTouchMove);
      list.removeEventListener('click', onClick, true);
      list.removeEventListener('contextmenu', onContextMenu, true);
    };
  }, [listRef]);

  const canTap = useCallback(
    () =>
      !opener.current.holding &&
      performance.now() - opener.current.releasedAt >= MESSAGE_GHOST_CLICK_MS,
    [],
  );

  return { canTap };
}
