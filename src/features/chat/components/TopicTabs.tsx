import { EditOutlined, LockOutlined, MoreOutlined, PlusOutlined, ReloadOutlined, UnlockOutlined } from '@ant-design/icons';
import { Dropdown } from 'antd';
import { useCallback, useRef } from 'react';
import { countLabel } from '@/lib/text';
import { TOPIC_GENERAL_TITLE, topicKeyOf } from '@/lib/topicConstants';
import type { RoomTopic } from '@/types';
import { useHorizontalWheel } from '../hooks/useHorizontalWheel';

export function TopicTabs(props: {
  topics: RoomTopic[];
  activeKey: string;
  canManage: boolean;
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  onSelect: (key: string) => void;
  onEdit: (topic: RoomTopic | null) => void;
  onChangeClosed: (topic: RoomTopic, closed: boolean) => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  useHorizontalWheel(listRef);
  const revealActiveTab = useCallback((tab: HTMLDivElement | null) => {
    tab?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }, []);

  const ready = !props.loading && !props.failed;
  const general = props.topics.find((topic) => topic.id === null);
  const orderedTopics = ready
    ? props.topics.filter((topic) => topic.id !== null).sort((a, b) =>
      Date.parse(a.createdAt) - Date.parse(b.createdAt) || topicKeyOf(a.id).localeCompare(topicKeyOf(b.id)),
    )
    : [];

  return (
    <div ref={listRef} className="chat-topic-tabs" role="group" aria-label="Chủ đề">
      {[general, ...orderedTopics].map((topic) => {
        const key = topicKeyOf(topic?.id);
        const title = topic?.title ?? TOPIC_GENERAL_TITLE;
        const active = props.activeKey === key;
        const unreadCount = topic?.unreadCount ?? 0;
        const tab = (
          <button
            type="button"
            className={`chat-topic-btn${active ? ' active' : ''}`}
            title={title}
            aria-pressed={active}
            onClick={() => props.onSelect(key)}
          >
            {topic?.iconEmoji ? <span aria-hidden="true">{topic.iconEmoji}</span> : null}
            <span className="chat-topic-name">{title}</span>
            {topic?.closedAt ? <LockOutlined aria-label="Đã đóng" /> : null}
            {topic?.mentioned ? <span className="chat-topic-mention" aria-label="Bạn được nhắc tên">@</span> : null}
            {unreadCount > 0 ? <span className="room-filter-badge">{countLabel(unreadCount)}</span> : null}
          </button>
        );
        if (!props.canManage || !topic?.id) {
          return <div key={key} ref={active ? revealActiveTab : undefined} className="chat-topic-tab">{tab}</div>;
        }

        const menu = {
          items: [
            { key: 'edit', icon: <EditOutlined />, label: 'Sửa chủ đề', onClick: () => props.onEdit(topic) },
            {
              key: 'closed',
              icon: topic.closedAt ? <UnlockOutlined /> : <LockOutlined />,
              label: topic.closedAt ? 'Mở lại chủ đề' : 'Đóng chủ đề',
              onClick: () => props.onChangeClosed(topic, !topic.closedAt),
            },
          ],
        };
        return (
          <div key={key} ref={active ? revealActiveTab : undefined} className="chat-topic-tab">
            <Dropdown trigger={['contextMenu']} menu={menu}>{tab}</Dropdown>
            {active ? (
              <Dropdown trigger={['click']} menu={menu}>
                <button type="button" className="chat-topic-more" aria-label={`Tùy chọn ${title}`}>
                  <MoreOutlined />
                </button>
              </Dropdown>
            ) : null}
          </div>
        );
      })}
      {props.failed ? (
        <button
          type="button"
          className="chat-topic-btn chat-topic-action"
          aria-label="Tải lại chủ đề"
          title="Tải lại chủ đề"
          onClick={props.onRetry}
        >
          <ReloadOutlined />
        </button>
      ) : null}
      {ready && props.canManage ? (
        <button
          type="button"
          className="chat-topic-btn chat-topic-action"
          aria-label="Tạo chủ đề"
          title="Tạo chủ đề"
          onClick={() => props.onEdit(null)}
        >
          <PlusOutlined />
          <span>Chủ đề</span>
        </button>
      ) : null}
    </div>
  );
}
