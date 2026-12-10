import { WHEEL_LINE_PX } from '@/lib/chatScrollConstants';

type ScrollBox = { scrollLeft: number; scrollWidth: number; clientWidth: number };
type Wheel = { deltaX: number; deltaY: number; deltaMode: number };

/**
 * Chuột thường chỉ lăn dọc (deltaY) nên dải cuộn ngang không nhúc nhích. Trả số px cần cuộn ngang cho một cú lăn;
 * 0 khi không nên can thiệp: trackpad vuốt ngang (trình duyệt tự cuộn) hoặc đã tới mép (để khung cha cuộn dọc tiếp).
 */
export function horizontalWheelDelta(box: ScrollBox, wheel: Wheel): number {
  if (Math.abs(wheel.deltaX) >= Math.abs(wheel.deltaY)) {
    return 0;
  }
  const unit = wheel.deltaMode === 1 ? WHEEL_LINE_PX : wheel.deltaMode === 2 ? box.clientWidth : 1;
  const max = Math.max(0, box.scrollWidth - box.clientWidth);
  const next = Math.min(max, Math.max(0, box.scrollLeft + wheel.deltaY * unit));
  return next - box.scrollLeft;
}
