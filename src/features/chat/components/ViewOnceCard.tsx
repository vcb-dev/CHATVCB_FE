import { EyeInvisibleOutlined, EyeOutlined } from '@ant-design/icons';
import { Image, message as antMessage } from 'antd';
import { useState } from 'react';
import { ApiError, api, fileSrc } from '@/api/client';
import type { ChatMessage } from '@/types';

/**
 * Ảnh xem 1 lần. Payload không có URL: người nhận bấm thì BE trả URL đúng một lần rồi ghi lại là đã xem.
 * Khung xem không có nút tải về / sao chép như ảnh thường.
 */
export function ViewOnceCard({ message, userId }: { message: ChatMessage; userId: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  // Đã mở trên máy này: không chờ socket `message.updated` mới đổi ô
  const [openedHere, setOpenedHere] = useState(false);
  const mine = message.userId === userId;
  const openedBy = message.viewOnceOpenedBy ?? [];
  const opened = openedHere || openedBy.includes(userId);

  if (mine) {
    return (
      <div className="view-once-card is-mine">
        <EyeOutlined />
        <span>
          <strong>Ảnh xem 1 lần</strong>
          <small>{openedBy.length ? `${openedBy.length} người đã mở` : 'Chưa ai mở'}</small>
        </span>
      </div>
    );
  }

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
      setOpenedHere(true);
      setUrl(res.url);
    } catch (err) {
      if (err instanceof ApiError && err.status === 410) {
        setOpenedHere(true);
      }
      antMessage.error(err instanceof Error ? err.message : 'Không mở được ảnh.');
    } finally {
      setOpening(false);
    }
  }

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
          <strong>Ảnh · Xem 1 lần</strong>
          <small>{opening ? 'Đang mở…' : 'Bấm để xem. Đóng lại là không xem lại được.'}</small>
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
                // Đóng khung xem là hết: bỏ URL khỏi bộ nhớ, ô chuyển sang "Ảnh đã được xem"
                setUrl(null);
              }
            },
          }}
        />
      ) : null}
    </>
  );
}
