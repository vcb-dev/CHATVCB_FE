import { ArrowDownOutlined, RobotOutlined } from '@ant-design/icons';
import { Avatar, Button, Checkbox, Popover } from 'antd';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { ChatMessage, Room, RoomMember, RoomRead } from '@/types';
import { useBackClose } from '../hooks/useBackClose';
import { useMessageGestures } from '../hooks/useMessageGestures';
import { useOnline } from '../hooks/useOutbox';
import { isTemp } from '../utils/messageCache';
import { messageMenuItems } from '../utils/messageMenu';
import { isSelectable } from '../utils/selection';
import { mentionsUser } from '../utils/mentions';
import { buildSeen } from '../utils/seen';
import { sameDay } from '../utils/format';
import { DateDivider } from './DateDivider';
import { MessageActionSheet } from './MessageActionSheet';
import { MessageRow } from './MessageRow';
import { ReadReceiptList } from './ReadReceiptList';
import { SystemNotice } from './SystemNotice';
import { UnreadDivider } from './UnreadDivider';

const NO_READERS: RoomRead[] = [];

function sameCluster(a: ChatMessage, b: ChatMessage) {
  if (a.role !== b.role || a.userId !== b.userId || a.authorName !== b.authorName) {
    return false;
  }
  if (!sameDay(a.createdAt, b.createdAt)) {
    return false;
  }
  const diff = Math.abs(new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  return diff <= 5 * 60_000;
}

export function MessageList(props: {
  listRef: RefObject<HTMLDivElement | null>;
  messages: ChatMessage[];
  unreadFromId: string | null;
  reads: RoomRead[];
  /** Thành viên phòng, dùng cho "đã đọc / chưa đọc" trong nhóm. */
  members: RoomMember[];
  /** Tin của phòng đang mở chưa nạp xong. */
  loading?: boolean;
  /** Shown in place of the list when the room has no messages yet. */
  empty?: ReactNode;
  /** Nhóm: tin của mình hiện vòng "đã đọc" kiểu Lark thay cho avatar "đã xem". */
  readReceipts?: boolean;
  showAuthorNames?: boolean;
  userId: string;
  myHandle: string;
  loadingOlder: boolean;
  pending: boolean;
  canSaveToCloud?: boolean;
  canPin?: boolean;
  canManage?: boolean;
  mentionsEnabled?: boolean;
  showDelivery?: boolean;
  selecting?: boolean;
  selectedIds?: ReadonlySet<string>;
  onToggleSelect?: (message: ChatMessage) => void;
  onLoadOlder: () => Promise<void>;
  /** Đang xem tin cũ: hiện nút xuống tin mới nhất ở góc dưới khung tin */
  showJumpLatest: boolean;
  onJumpLatest: () => void;
  onMarkRead: () => void;
  onViewProfile: (userId: string) => void;
  onOpenRoom: (room: Room) => void;
  onAction: (key: string, message: ChatMessage) => Promise<void>;
  onReact: (message: ChatMessage, emoji: string) => Promise<void>;
  onJump: (id: string, createdAt?: string) => Promise<void>;
  onMessageUpdated?: (m: ChatMessage) => void;
  onOpenNote?: (noteId: string) => void;
}) {
  const { messages, reads, userId, myHandle } = props;
  // "Đã xem / đã nhận / đã đọc" chỉ tính trên tin thật; tin tạm chưa có id nên chưa ai đọc được
  const confirmed = useMemo(() => messages.filter((item) => !isTemp(item)), [messages]);
  const seen = useMemo(
    () => buildSeen(confirmed, reads, props.members, userId),
    [confirmed, reads, props.members, userId],
  );
  const online = useOnline();

  // Các hàm của dòng tin giữ nguyên danh tính giữa các lần vẽ (luôn gọi bản mới nhất), nhờ đó
  // MessageRow chỉ vẽ lại khi dữ liệu của chính nó đổi chứ không phải mỗi lần ChatPage vẽ.
  const latest = useRef(props);
  latest.current = props;
  const handlers = useMemo(
    () => ({
      onMarkRead: () => latest.current.onMarkRead(),
      onViewProfile: (id: string) => latest.current.onViewProfile(id),
      onOpenRoom: (room: Room) => latest.current.onOpenRoom(room),
      onAction: (key: string, message: ChatMessage) => latest.current.onAction(key, message),
      onReact: (message: ChatMessage, emoji: string) => latest.current.onReact(message, emoji),
      onJump: (id: string, createdAt?: string) => latest.current.onJump(id, createdAt),
      onMessageUpdated: (message: ChatMessage) => latest.current.onMessageUpdated?.(message),
    }),
    [],
  );

  // Một hộp "Đã đọc | Chưa đọc" dùng chung, neo vào vòng vừa bấm (nhẹ hơn một Popover cho mỗi tin)
  const [receiptAt, setReceiptAt] = useState<{
    id: string;
    rect: { left: number; top: number; width: number; height: number };
  } | null>(null);
  // Màn cảm ứng không có hover: nhấn giữ một tin mở bảng thao tác dưới đáy (như app điện thoại)
  const [sheet, setSheet] = useState<{ id: string; row: HTMLElement } | null>(null);
  const openReceipt = useMemo(
    () => (message: ChatMessage, anchor: HTMLElement) => {
      const { left, top, width, height } = anchor.getBoundingClientRect();
      setReceiptAt({ id: message.id, rect: { left, top, width, height } });
    },
    [],
  );
  const findMessage = (id: string) => latest.current.messages.find((item) => item.id === id);
  const { canTap } = useMessageGestures(props.listRef, {
    enabled: !props.selecting && !props.loading,
    canReply: (id) => {
      const message = findMessage(id);
      return Boolean(message && !message.recalled);
    },
    onSwipeReply: (id) => {
      const message = findMessage(id);
      if (message) {
        handlers.onMarkRead();
        void handlers.onAction('reply', message);
      }
    },
    onLongPress: (id, row) => {
      handlers.onMarkRead();
      setReceiptAt(null);
      setSheet({ id, row });
    },
  });
  const closeSheet = useCallback(() => setSheet(null), []);
  // Back của điện thoại đóng bảng thay vì rời phòng
  useBackClose(Boolean(sheet), closeSheet);
  useEffect(() => {
    setReceiptAt(null);
    setSheet(null);
  }, [props.loading]);
  const openedMessage = receiptAt ? messages.find((item) => item.id === receiptAt.id) : undefined;
  const openedReceipt = openedMessage ? seen.receiptOf(openedMessage) : null;
  // Tin bị xoá / thu hồi khỏi danh sách trong lúc bảng đang mở thì bảng tự đóng
  const sheetMessage = sheet ? messages.find((item) => item.id === sheet.id) : undefined;

  return (
    <div
      className="messages"
      ref={props.listRef}
      onScroll={(e) => {
        if (receiptAt) {
          setReceiptAt(null);
        }
        if (e.currentTarget.scrollTop < 40) {
          void props.onLoadOlder();
        }
      }}
    >
      {props.loading ? <div className="messages-opening">Đang tải tin nhắn…</div> : null}
      {!props.loading && messages.length === 0 ? props.empty : null}
      {props.loadingOlder ? (
        <div className="messages-loading">Đang tải tin cũ…</div>
      ) : null}
      {messages.map((message, index) => {
        const showDate = index === 0 || !sameDay(messages[index - 1].createdAt, message.createdAt);
        const dateDivider = showDate ? <DateDivider iso={message.createdAt} /> : null;
        const unreadDivider = message.id === props.unreadFromId ? <UnreadDivider /> : null;
        if (message.role === 'system') {
          return (
            <Fragment key={message.id}>
              {dateDivider}
              {unreadDivider}
              <SystemNotice
                message={message}
                onJump={props.onJump}
                onOpenNote={props.onOpenNote}
              />
            </Fragment>
          );
        }
        const mine = message.userId === userId;
        const first = index === 0 || !sameCluster(messages[index - 1], message);
        const last = index === messages.length - 1 || !sameCluster(message, messages[index + 1]);
        const temp = isTemp(message);
        const receipt = props.readReceipts && !temp ? seen.receiptOf(message) : null;
        const selectable = props.selecting && isSelectable(message);
        const selected = selectable && Boolean(props.selectedIds?.has(message.id));
        const row = (
          <MessageRow
            message={message}
            userId={userId}
            myHandle={myHandle}
            mine={mine}
            first={first}
            last={last}
            showName={Boolean(props.showAuthorNames) && first && !mine}
            tagged={!mine && Boolean(props.mentionsEnabled) && mentionsUser(message.content, myHandle, true)}
            mentionsEnabled={props.mentionsEnabled}
            viewers={temp ? NO_READERS : seen.viewersOf(message)}
            lastReaders={receipt || temp ? NO_READERS : seen.lastSeenOn(message)}
            delivery={props.showDelivery && !receipt && !temp ? seen.deliveryOf(message) : null}
            offline={temp && !online}
            readCount={receipt?.read.length}
            readTotal={receipt ? receipt.read.length + receipt.unread.length : undefined}
            readOpen={receiptAt?.id === message.id}
            onOpenReceipt={openReceipt}
            canSaveToCloud={props.canSaveToCloud}
            canPin={props.canPin}
            canManage={props.canManage}
            onMarkRead={handlers.onMarkRead}
            onViewProfile={handlers.onViewProfile}
            onOpenRoom={handlers.onOpenRoom}
            onAction={handlers.onAction}
            onReact={handlers.onReact}
            onJump={handlers.onJump}
            onMessageUpdated={handlers.onMessageUpdated}
          />
        );
        return (
          <Fragment key={message.id}>
            {dateDivider}
            {unreadDivider}
            {selectable ? (
              <div
                className={selected ? 'select-line selected' : 'select-line'}
                onClick={() => props.onToggleSelect?.(message)}
              >
                <Checkbox checked={selected} />
                <div className="select-line-body">{row}</div>
              </div>
            ) : (
              row
            )}
          </Fragment>
        );
      })}
      {props.showJumpLatest && !props.loading ? (
        <div className="messages-jump-latest">
          <Button
            shape="circle"
            icon={<ArrowDownOutlined />}
            aria-label="Xuống tin nhắn mới nhất"
            title="Xuống tin nhắn mới nhất"
            onClick={props.onJumpLatest}
          />
        </div>
      ) : null}
      {receiptAt && openedReceipt ? (
        <Popover
          open
          trigger="click"
          placement="bottomRight"
          rootClassName="receipt-popover"
          content={<ReadReceiptList receipt={openedReceipt} />}
          onOpenChange={(open) => {
            if (!open) {
              setReceiptAt(null);
            }
          }}
        >
          <span
            className="receipt-anchor"
            style={{
              left: receiptAt.rect.left,
              top: receiptAt.rect.top,
              width: receiptAt.rect.width,
              height: receiptAt.rect.height,
            }}
          />
        </Popover>
      ) : null}
      {sheet && sheetMessage ? (
        <MessageActionSheet
          row={sheet.row}
          items={messageMenuItems(sheetMessage, {
            userId,
            mine: sheetMessage.userId === userId,
            canSaveToCloud: props.canSaveToCloud,
            canPin: props.canPin,
          })}
          canReact={!sheetMessage.recalled}
          myReactions={sheetMessage.reactions
            .filter((r) => r.userIds.includes(userId))
            .map((r) => r.emoji)}
          canTap={canTap}
          onReact={(emoji) => {
            closeSheet();
            void handlers.onReact(sheetMessage, emoji);
          }}
          onAction={(key) => {
            closeSheet();
            void handlers.onAction(key, sheetMessage);
          }}
          onClose={closeSheet}
        />
      ) : null}
      {props.pending ? (
        <div className="row theirs agent">
          <Avatar size={28} icon={<RobotOutlined />} style={{ background: '#31a24c' }} />
          <div className="stack">
            <div className="bubble pending">
              <p>Agent đang soạn tin...</p>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
