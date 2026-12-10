import { useEffect, type RefObject } from 'react';
import { horizontalWheelDelta } from '../utils/wheel';

/** Cho dải cuộn ngang ăn con lăn dọc của chuột. Nghe trực tiếp (passive: false) vì onWheel của React không chặn được cuộn trang. */
export function useHorizontalWheel(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) {
      return;
    }
    const onWheel = (event: WheelEvent) => {
      const delta = horizontalWheelDelta(el, event);
      if (delta !== 0) {
        event.preventDefault();
        el.scrollLeft += delta;
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [ref]);
}
