import { useQuery } from '@tanstack/react-query';
import { Modal, message } from 'antd';
import { useState } from 'react';
import { api } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import { ConversationPicker } from '@/components/ConversationPicker';
import { MAX_FORWARD_TARGETS } from '@/features/chat/utils/forward';
import { MEETING_CARD_TITLE_MAX } from '@/lib/meetingConstants';
import {
  targetRoomId,
  useConversationTargets,
  type ConversationTarget,
} from '@/lib/useConversationTargets';
import type { Meeting, Room } from '@/types';

const EMPTY_ROOMS: Room[] = [];

/**
 * "Gửi vào chat": gửi thẻ Cuộc họp (tin `rich: meeting`, có nút Tham gia) tới các nhóm / chat 1-1 đã chọn.
 * Tự tải danh sách phòng vì phòng họp chạy ở tab riêng, không có cache của màn chat.
 */
export function SendMeetingModal({
  meeting,
  onClose,
}: {
  meeting: Pick<Meeting, 'code' | 'title'> | null;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<ConversationTarget[]>([]);
  const [sending, setSending] = useState(false);
  // Key riêng: cache 'rooms' của màn chat có cách gộp trang riêng
  const rooms = useQuery({
    queryKey: queryKeys.sendMeetingRooms,
    queryFn: () => api.rooms(undefined, 100),
    enabled: Boolean(meeting),
    staleTime: 30_000,
  });
  // Cloud của tôi và chat 1-1 đang chặn (hai chiều) không phải nơi gửi lời mời được
  const loaded = (rooms.data?.data ?? EMPTY_ROOMS).filter(
    (room) => !room.isCloud && !room.blockedByMe && !room.blockedMe,
  );
  const { items, searching } = useConversationTargets(loaded, query, Boolean(meeting));

  function close() {
    setQuery('');
    setSelected([]);
    onClose();
  }

  async function send() {
    if (!meeting) {
      return;
    }
    const rich = {
      type: 'meeting' as const,
      code: meeting.code,
      title: meeting.title.trim().slice(0, MEETING_CARD_TITLE_MAX),
    };
    setSending(true);
    const failed: ConversationTarget[] = [];
    let firstError = '';
    for (const target of selected) {
      try {
        const roomId = await targetRoomId(target);
        await api.sendMessage(roomId, '', undefined, undefined, undefined, undefined, rich);
      } catch (err) {
        failed.push(target);
        firstError ||= err instanceof Error ? err.message : 'Lỗi không xác định';
      }
    }
    setSending(false);
    if (failed.length === 0) {
      message.success(`Đã gửi cuộc họp vào ${selected.length} cuộc trò chuyện.`);
      close();
      return;
    }
    message.error(`Không gửi được tới: ${failed.map((target) => target.name).join(', ')}. ${firstError}`);
    // Chỉ giữ nơi gửi hỏng để bấm Gửi lại không gửi trùng
    setSelected(failed);
  }

  return (
    <Modal
      open={Boolean(meeting)}
      title="Gửi cuộc họp vào chat"
      onCancel={close}
      onOk={() => void send()}
      okText="Gửi"
      cancelText="Hủy"
      okButtonProps={{ disabled: selected.length === 0 }}
      confirmLoading={sending}
      cancelButtonProps={{ disabled: sending }}
      closable={!sending}
      keyboard={!sending}
      mask={{ closable: !sending }}
      destroyOnHidden
    >
      <div className="forward-preview">
        {meeting ? `${meeting.title} · ID ${meeting.code}` : ''}
      </div>
      <ConversationPicker
        items={items}
        selected={selected.map((target) => target.key)}
        max={MAX_FORWARD_TARGETS}
        disabled={sending}
        query={query}
        onQueryChange={setQuery}
        emptyText={rooms.isLoading || searching ? 'Đang tải…' : 'Không có cuộc trò chuyện phù hợp'}
        onToggle={(item, checked) => {
          if (!checked) {
            setSelected((current) => current.filter((target) => target.key !== item.key));
            return;
          }
          const target = items.find((candidate) => candidate.key === item.key);
          if (target) {
            setSelected((current) => [...current, target]);
          }
        }}
      />
    </Modal>
  );
}
