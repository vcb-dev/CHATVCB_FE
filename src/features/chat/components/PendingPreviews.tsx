import { CloseOutlined, EyeOutlined } from '@ant-design/icons';
import type { PendingImage } from '@/types';

export function PendingPreviews({
  items,
  onRemove,
  viewOnce,
  onToggleViewOnce,
}: {
  items: PendingImage[];
  onRemove: (key: string) => void;
  /** Ảnh duy nhất sẽ gửi dạng xem 1 lần (chỉ khi đúng 1 ảnh chờ gửi) */
  viewOnce?: boolean;
  onToggleViewOnce?: () => void;
}) {
  if (!items.length) {
    return null;
  }
  return (
    <div className="pending-images">
      {items.map((item) => (
        <div key={item.key} className="pending-thumb">
          <img src={item.preview} alt="" />
          <button type="button" onClick={() => onRemove(item.key)} aria-label="Xóa ảnh">
            <CloseOutlined />
          </button>
        </div>
      ))}
      {items.length === 1 && onToggleViewOnce ? (
        <button
          type="button"
          className={`pending-view-once${viewOnce ? ' on' : ''}`}
          aria-pressed={Boolean(viewOnce)}
          onClick={onToggleViewOnce}
        >
          <EyeOutlined /> Xem 1 lần
        </button>
      ) : null}
    </div>
  );
}
