import { useQuery } from '@tanstack/react-query';
import { Modal, Spin, Tabs } from 'antd';
import { useMemo, useState } from 'react';
import { api } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import { UserAvatar } from '@/components/UserAvatar';
import type { ChatPoll, PollVoter } from '@/types';
import { formatTimeDayMonth } from '../utils/datetime';

const NOT_VOTED_TAB = 'not-voted';

/**
 * Mỗi phương án một tab (kiểu Zalo) + tab "Chưa bình chọn" lấy từ danh sách thành viên nhóm đã có trong cache.
 * Chỉ mount khi mở; phiếu đổi trong lúc đang xem thì danh sách tự cập nhật theo `poll`.
 */
export function PollVotersModal({
  poll,
  roomId,
  userId,
  initialTab,
  onClose,
  onViewProfile,
}: {
  poll: ChatPoll;
  roomId: string;
  userId: string;
  /** Tab mở sẵn: id phương án vừa bấm; không có thì phương án đầu tiên có người chọn */
  initialTab?: string | null;
  onClose: () => void;
  onViewProfile?: (userId: string) => void;
}) {
  const [tab, setTab] = useState(
    () => initialTab || poll.options.find((option) => option.count > 0)?.id || poll.options[0]?.id || NOT_VOTED_TAB,
  );
  const membersQuery = useQuery({
    queryKey: queryKeys.members(roomId),
    queryFn: () => api.members(roomId),
    enabled: Boolean(roomId),
  });

  const notVoted = useMemo<PollVoter[]>(() => {
    const voted = new Set(poll.options.flatMap((option) => option.voterIds));
    return (membersQuery.data ?? [])
      .filter((member) => !voted.has(member.id))
      .map((member) => ({ id: member.id, name: member.displayName || member.name, avatarUrl: member.avatarUrl ?? '' }));
  }, [poll.options, membersQuery.data]);

  const renderPeople = (people: PollVoter[], empty: string) =>
    people.length === 0 ? (
      <div className="poll-voters-empty">{empty}</div>
    ) : (
      <ul className="poll-voters-list">
        {people.map((person) => (
          <li key={person.id}>
            <button
              type="button"
              className="poll-voters-person"
              disabled={!onViewProfile}
              onClick={() => {
                onClose();
                onViewProfile?.(person.id);
              }}
            >
              <UserAvatar src={person.avatarUrl} name={person.name} size={32} zoomable={false} />
              <span className="poll-voters-name">{person.name}</span>
              {person.id === userId ? <span className="poll-voters-me">Bạn</span> : null}
            </button>
          </li>
        ))}
      </ul>
    );

  const notVotedChildren = membersQuery.isPending ? (
    <div className="poll-voters-empty">
      <Spin size="small" />
    </div>
  ) : membersQuery.isError ? (
    <div className="poll-voters-empty">Không tải được danh sách thành viên.</div>
  ) : (
    renderPeople(notVoted, 'Mọi người đều đã bình chọn.')
  );

  return (
    <Modal
      title={poll.question}
      open
      onCancel={onClose}
      footer={null}
      className="poll-voters-modal"
    >
      <div className="poll-voters-sub">
        {poll.multiple ? 'Chọn nhiều phương án' : 'Chọn một phương án'} · {poll.totalVoters} người đã bình chọn
        {poll.closed ? ' · Đã kết thúc' : poll.closesAt ? ` · Hết hạn ${formatTimeDayMonth(poll.closesAt)}` : ''}
      </div>
      <Tabs
        activeKey={tab}
        onChange={setTab}
        items={[
          ...poll.options.map((option) => ({
            key: option.id,
            label: (
              <span className="poll-voters-tab" title={option.text}>
                <span className="poll-voters-tab-text">{option.text}</span> ({option.count})
              </span>
            ),
            children: renderPeople(option.voters, 'Chưa có ai chọn phương án này.'),
          })),
          {
            key: NOT_VOTED_TAB,
            label: `Chưa bình chọn${membersQuery.data ? ` (${notVoted.length})` : ''}`,
            children: notVotedChildren,
          },
        ]}
      />
    </Modal>
  );
}
