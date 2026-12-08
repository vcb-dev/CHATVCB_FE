import { FieldTimeOutlined } from '@ant-design/icons';
import { useEffect, useRef, useState } from 'react';
import { remainingLabel } from '../utils/expiry';

const SECOND_MS = 1000;
const MINUTE_MS = 60 * SECOND_MS;
const HOUR_MS = 60 * MINUTE_MS;

/** Đồng hồ đếm ngược của tin tự hủy; tới giờ thì gọi `onExpired` một lần (không chờ BE quét). */
export function ExpiryCountdown({ expiresAt, onExpired }: { expiresAt: string; onExpired: () => void }) {
  const deadline = new Date(expiresAt).getTime();
  const [now, setNow] = useState(() => Date.now());
  const onExpiredRef = useRef(onExpired);
  onExpiredRef.current = onExpired;
  const left = deadline - now;

  useEffect(() => {
    if (left <= 0) {
      onExpiredRef.current();
      return;
    }
    // Dưới 1 giờ nhãn đổi từng giây; xa hơn nhãn tính theo giờ/ngày nên mỗi phút là đủ
    const step = left < HOUR_MS ? SECOND_MS : MINUTE_MS;
    const timer = window.setTimeout(() => setNow(Date.now()), Math.min(step, left));
    return () => window.clearTimeout(timer);
  }, [left]);

  return (
    <span className="expiry-mark" title={`Tự hủy lúc ${new Date(deadline).toLocaleString('vi-VN')}`}>
      <FieldTimeOutlined /> {remainingLabel(left)}
    </span>
  );
}
