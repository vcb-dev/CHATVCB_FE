import {
  CheckSquareOutlined,
  CloudUploadOutlined,
  CopyOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  FileImageOutlined,
  PictureOutlined,
  PlusOutlined,
  PushpinOutlined,
  RollbackOutlined,
  ShareAltOutlined,
  UndoOutlined,
} from '@ant-design/icons';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { EMOJIS, QUICK_REACTIONS } from '../utils/emojis';
import type { MessageMenuItem } from '../utils/messageMenu';

const ICONS: Record<string, ReactNode> = {
  reply: <RollbackOutlined />,
  forward: <ShareAltOutlined />,
  saveCloud: <CloudUploadOutlined />,
  shareLibrary: <PictureOutlined />,
  saveImages: <DownloadOutlined />,
  copy: <CopyOutlined />,
  edit: <EditOutlined />,
  copyImage: <FileImageOutlined />,
  pin: <PushpinOutlined />,
  select: <CheckSquareOutlined />,
  delete: <DeleteOutlined />,
  recall: <UndoOutlined />,
};

// Lớp của dòng tin quyết định màu bong bóng (tin mình / người khác / Agent / nhắc tên mình)
const ROW_KINDS = ['mine', 'theirs', 'agent', 'tagged'];

/**
 * Bảng nhấn giữ tin trên điện thoại, kiểu app chat di động: nền mờ, bản sao bong bóng nổi lên với hàng cảm xúc phía
 * trên, danh sách thao tác trượt lên từ đáy. Cùng danh sách với menu chuột phải trên máy tính (messageMenuItems).
 * Nút Back đóng bảng do nơi mở lo (useBackClose ở MessageList): gọi lúc bảng mount thì StrictMode chạy effect hai lần,
 * lần dọn đầu `history.go(-1)` đóng luôn bảng vừa mở.
 */
export function MessageActionSheet(props: {
  /** Dòng tin (.row) được nhấn giữ: chép bong bóng của nó làm bản xem trước. */
  row: HTMLElement;
  items: MessageMenuItem[];
  /** Tin đã thu hồi không thả cảm xúc được. */
  canReact: boolean;
  myReactions: string[];
  /** Ngón tay mở bảng đã nhả ra chưa: bỏ qua cú click "ma" rơi trúng nút trong bảng. */
  canTap: () => boolean;
  onReact: (emoji: string) => void;
  onAction: (key: string) => void;
  onClose: () => void;
}) {
  const previewRef = useRef<HTMLDivElement>(null);
  const [allEmojis, setAllEmojis] = useState(false);
  const { row, onClose } = props;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Bản sao tĩnh của bong bóng (chữ, ảnh, thẻ…), giữ đúng bề ngang như trong khung chat
  useLayoutEffect(() => {
    const host = previewRef.current;
    const bubble = row.querySelector<HTMLElement>('.bubble');
    if (!host || !bubble) {
      return;
    }
    const copy = bubble.cloneNode(true) as HTMLElement;
    copy.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
    copy.style.width = `${bubble.getBoundingClientRect().width}px`;
    host.replaceChildren(copy);
    return () => host.replaceChildren();
  }, [row]);

  const tap = (run: () => void) => () => {
    if (props.canTap()) {
      run();
    }
  };
  const kinds = ROW_KINDS.filter((kind) => row.classList.contains(kind));
  const mine = kinds.includes('mine');
  const emojiButton = (emoji: string) => (
    <button
      key={emoji}
      type="button"
      className={`msg-sheet-emoji${props.myReactions.includes(emoji) ? ' picked' : ''}`}
      aria-label={`Thả ${emoji}`}
      onClick={tap(() => props.onReact(emoji))}
    >
      {emoji}
    </button>
  );

  return createPortal(
    <div className="msg-sheet" role="dialog" aria-modal="true" aria-label="Thao tác với tin nhắn">
      <div className="msg-sheet-backdrop" onClick={tap(onClose)} />
      <div className={`msg-sheet-focus ${mine ? 'mine' : 'theirs'}`} onClick={tap(onClose)}>
        {props.canReact ? (
          <div className="msg-sheet-reactions" onClick={(e) => e.stopPropagation()}>
            {QUICK_REACTIONS.map(emojiButton)}
            <button
              type="button"
              className={`msg-sheet-emoji more${allEmojis ? ' picked' : ''}`}
              aria-label="Thêm cảm xúc"
              aria-expanded={allEmojis}
              onClick={tap(() => setAllEmojis((open) => !open))}
            >
              <PlusOutlined />
            </button>
          </div>
        ) : null}
        <div
          ref={previewRef}
          className={['msg-sheet-preview', 'row', 'first', 'last', ...kinds].join(' ')}
          aria-hidden="true"
        />
      </div>
      <div className="msg-sheet-panel">
        {allEmojis ? (
          <div className="msg-sheet-emoji-grid">{EMOJIS.map(emojiButton)}</div>
        ) : (
          props.items.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`msg-sheet-item${item.danger ? ' danger' : ''}`}
              disabled={item.disabled}
              onClick={tap(() => props.onAction(item.key))}
            >
              <span className="msg-sheet-icon">{ICONS[item.key]}</span>
              <span>{item.label}</span>
            </button>
          ))
        )}
      </div>
    </div>,
    document.body,
  );
}
