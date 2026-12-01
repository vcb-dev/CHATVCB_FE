// Cử chỉ chạm trên tin nhắn (PWA / trình duyệt điện thoại): vuốt phải để trả lời, nhấn giữ để mở bảng thao tác.

// Nhấn giữ bao lâu thì mở bảng thao tác. Ngắn hơn ~500 ms của Android để bảng mở trước menu hệ thống
export const MESSAGE_LONG_PRESS_MS = 450;

// Ngón tay xê dịch quá chừng này thì không còn là chạm/nhấn giữ nữa mà là vuốt hoặc cuộn
export const MESSAGE_TOUCH_SLOP_PX = 8;

// Vuốt ngang phải trội hơn dọc chừng này lần mới tính là vuốt trả lời, nghiêng hơn thì để danh sách cuộn
export const MESSAGE_SWIPE_DIRECTION_RATIO = 1.2;

// Kéo tin sang phải quá ngưỡng này rồi thả ra là trả lời (gần bằng bề ngang mũi tên ↩ hiện bên trái tin)
export const MESSAGE_SWIPE_REPLY_PX = 56;

// Tin kéo xa nhất; qua ngưỡng trả lời thì kéo nặng dần như dây chun
export const MESSAGE_SWIPE_MAX_PX = 84;

// Hệ số kéo phần vượt ngưỡng trả lời
export const MESSAGE_SWIPE_RESIST = 0.35;

// Vuốt bắt đầu sát mép trái màn hình là cử chỉ Back của hệ điều hành (iOS, Android cử chỉ), không phải trả lời
export const MESSAGE_SWIPE_EDGE_GUARD_PX = 24;

// Thời gian tin trượt về chỗ cũ sau khi thả (khớp transition của .row.swipe-back trong index.css)
export const MESSAGE_SWIPE_BACK_MS = 180;

// Sau khi nhả ngón tay, trình duyệt có thể sinh thêm một cú click "ma" ngay chỗ đó;
// bỏ qua click trong khoảng này để nó không rơi trúng nút của bảng vừa mở hay mở ảnh dưới ngón tay
export const MESSAGE_GHOST_CLICK_MS = 350;

// Rung nhẹ khi mở bảng / vuốt qua ngưỡng (chỉ Android có navigator.vibrate)
export const MESSAGE_HAPTIC_MS = 10;
