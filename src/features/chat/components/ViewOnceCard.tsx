import { EyeInvisibleOutlined, EyeOutlined } from '@ant-design/icons';
import { Image, message as antMessage } from 'antd';
import { useState } from 'react';
import { ApiError, api, fileSrc } from '@/api/client';
import type { ChatMessage } from '@/types';

/**
 * Ảnh xem 1 lần. Payload không có URL: bấm thì BE mới trả URL. Người nhận mở đúng một lần (BE ghi lại là đã xem);
 * người gửi xem lại ảnh của mình bao nhiêu lần cũng được và không tính vào "đã mở".
 * Khung xem không có nút tải về / sao chép như ảnh thường.
 */
export function ViewOnceCard({ message, userId }: { message: ChatMessage; userId: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  // Đã mở trên máy này: không chờ socket `message.updated` mới đổi ô
  const [openedHere, setOpenedHere] = useState(false);
  const mine = message.userId === userId;
  const openedBy = message.viewOnceOpenedBy ?? [];
  const opened = !mine && (openedHere || openedBy.includes(userId));

  if (opened && !url) {
    return (
      <div className="view-once-card is-opened">
        <EyeInvisibleOutlined />
        <span>
          <strong>Ảnh đã được xem</strong>
        </span>
      </div>
    );
  }

  async function open() {
    if (opening) {
      return;
    }
    setOpening(true);
    try {
      const res = await api.openViewOnce(message.roomId, message.id);
      if (!mine) {
        setOpenedHere(true);
      }
      setUrl(res.url);
    } catch (err) {
      if (!mine && err instanceof ApiError && err.status === 410) {
        setOpenedHere(true);
      }
      antMessage.error(err instanceof Error ? err.message : 'Không mở được ảnh.');
    } finally {
      setOpening(false);
    }
  }

  const hint = opening
    ? 'Đang mở…'
    : mine
      ? `${openedBy.length ? `${openedBy.length} người đã mở` : 'Chưa ai mở'} · Bấm để xem`
      : 'Bấm để xem. Đóng lại là không xem lại được.';

  return (
    <>
      <button
        type="button"
        className="view-once-card is-ready"
        disabled={opening}
        onClick={(event) => {
          event.stopPropagation();
          void open();
        }}
      >
        <EyeOutlined />
        <span>
          <strong>{mine ? 'Ảnh xem 1 lần' : 'Ảnh · Xem 1 lần'}</strong>
          <small>{hint}</small>
        </span>
      </button>
      {url ? (
        <Image
          src={fileSrc(url)}
          alt=""
          style={{ display: 'none' }}
          preview={{
            open: true,
            src: fileSrc(url),
            onOpenChange: (next) => {
              if (!next) {
                // Đóng khung xem: bỏ URL khỏi bộ nhớ. Người nhận chuyển sang "Ảnh đã được xem", người gửi giữ ô để xem lại
                setUrl(null);
              }
            },
          }}
        />
      ) : null}
    </>
  );
}
