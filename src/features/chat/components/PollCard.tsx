import { BarChartOutlined, LockOutlined, PlusOutlined } from '@ant-design/icons';
import {
  Avatar,
  Button,
  Checkbox,
  Input,
  Modal,
  Radio,
  Space,
  message as antMessage,
} from 'antd';
import { useState } from 'react';
import { api } from '@/api/client';
import { UserAvatar } from '@/components/UserAvatar';
import type { ChatMessage } from '@/types';
import { errorText } from '@/lib/errors';
import { formatTimeDayMonth } from '../utils/datetime';
import { PollVotersModal } from './PollVotersModal';

export function PollCard({
  message,
  userId,
  canManage,
  onUpdated,
  onViewProfile,
}: {
  message: ChatMessage;
  userId: string;
  canManage: boolean;
  onUpdated: (m: ChatMessage) => void;
  onViewProfile?: (userId: string) => void;
}) {
  const poll = message.poll;
  const [newOptionText, setNewOptionText] = useState('');
  const [addingOption, setAddingOption] = useState(false);
  const [showAddInput, setShowAddInput] = useState(false);
  const [voting, setVoting] = useState(false);
  // Popup "ai chọn gì": undefined = đóng, null = mở ở tab mặc định, id = mở sẵn tab phương án đó
  const [votersTab, setVotersTab] = useState<string | null | undefined>(undefined);

  if (!poll) {
    return null;
  }

  const myIds = poll.options
    .filter((o) => o.voterIds.includes(userId))
    .map((o) => o.id);

  const canAddOption =
    !poll.closed &&
    poll.options.length < 20 &&
    (poll.allowAddOptions || poll.creatorId === userId || canManage);

  const canClosePoll =
    !poll.closed && (poll.creatorId === userId || canManage);

  const handleVote = async (optId: string) => {
    if (poll.closed || voting) {
      return;
    }
    let nextIds: string[];
    if (poll.multiple) {
      nextIds = myIds.includes(optId)
        ? myIds.filter((id) => id !== optId)
        : [...myIds, optId];
    } else {
      nextIds = myIds.includes(optId) ? [] : [optId];
    }

    setVoting(true);
    try {
      const next = await api.votePoll(message.roomId, poll.id, nextIds);
      onUpdated(next);
    } catch (err) {
      void antMessage.error(errorText(err, 'Bình chọn thất bại.'));
    } finally {
      setVoting(false);
    }
  };

  const handleAddOption = async () => {
    const text = newOptionText.trim();
    if (!text || addingOption) {
      return;
    }
    setAddingOption(true);
    try {
      const next = await api.addPollOption(message.roomId, poll.id, text);
      onUpdated(next);
      setNewOptionText('');
      setShowAddInput(false);
    } catch (err) {
      void antMessage.error(errorText(err, 'Thêm phương án thất bại.'));
    } finally {
      setAddingOption(false);
    }
  };

  const handleConfirmClose = () => {
    Modal.confirm({
      title: 'Khóa bình chọn?',
      content: 'Sau khi khóa, không ai bình chọn được nữa.',
      okText: 'Khóa bình chọn',
      cancelText: 'Hủy',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const next = await api.closePoll(message.roomId, poll.id);
          onUpdated(next);
        } catch (err) {
          void antMessage.error(errorText(err, 'Khóa bình chọn thất bại.'));
        }
      },
    });
  };

  const maxVoters = Math.max(poll.totalVoters, 1);

  return (
    <div
      className={`poll-card${poll.closed ? ' poll-closed' : ''}`}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="poll-card-head">
        <span className="poll-card-kind">
          <BarChartOutlined /> Bình chọn
        </span>
      </div>
      <div className="poll-header">
        <strong className="poll-question">{poll.question}</strong>
        <div className="poll-sub">
          {poll.multiple ? 'Chọn nhiều phương án' : 'Chọn một phương án'}
        </div>
      </div>

      <div className="poll-options">
        {poll.options.map((opt) => {
          const isMine = myIds.includes(opt.id);
          const percent = (opt.count / maxVoters) * 100;

          return (
            <div
              key={opt.id}
              className={`poll-option${isMine ? ' mine' : ''}`}
              onClick={() => void handleVote(opt.id)}
            >
              <div
                className="poll-bar"
                style={{ width: `${percent}%` }}
              />
              <div className="poll-option-content">
                <div className="poll-option-left">
                  {poll.multiple ? (
                    <Checkbox
                      checked={isMine}
                      disabled={poll.closed}
                      onClick={(e) => e.stopPropagation()}
                      onChange={() => void handleVote(opt.id)}
                    />
                  ) : (
                    <Radio
                      checked={isMine}
                      disabled={poll.closed}
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleVote(opt.id);
                      }}
                    />
                  )}
                  <span className="poll-option-text">{opt.text}</span>
                </div>

                <div
                  className="poll-option-right"
                  role="button"
                  tabIndex={0}
                  title="Xem ai đã chọn"
                  aria-label={`Xem ai đã chọn “${opt.text}”`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setVotersTab(opt.id);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      e.stopPropagation();
                      setVotersTab(opt.id);
                    }
                  }}
                >
                  {opt.voters.length > 0 ? (
                    <Avatar.Group
                      max={{ count: 3 }}
                      size={20}
                      className="poll-voter-avatars"
                    >
                      {opt.voters.map((v) => (
                        <UserAvatar
                          key={v.id}
                          src={v.avatarUrl}
                          name={v.name}
                          size={20}
                          zoomable={false}
                        />
                      ))}
                    </Avatar.Group>
                  ) : null}

                  <span className="poll-count">{opt.count}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {canAddOption ? (
        <div className="poll-add-section">
          {showAddInput ? (
            <Space.Compact orientation="horizontal" style={{ width: '100%' }}>
              <Input
                placeholder="Nhập phương án mới..."
                value={newOptionText}
                onChange={(e) => setNewOptionText(e.target.value)}
                maxLength={100}
                onPressEnter={() => void handleAddOption()}
                autoFocus
              />
              <Button
                type="primary"
                size="small"
                loading={addingOption}
                disabled={!newOptionText.trim()}
                onClick={() => void handleAddOption()}
              >
                Thêm
              </Button>
              <Button size="small" onClick={() => setShowAddInput(false)}>Hủy</Button>
            </Space.Compact>
          ) : (
            <Button
              type="dashed"
              size="small"
              icon={<PlusOutlined />}
              onClick={() => setShowAddInput(true)}
              style={{ width: '100%' }}
            >
              Thêm phương án
            </Button>
          )}
        </div>
      ) : null}

      <div className="poll-foot">
        <span className="poll-stats">
          <button type="button" className="poll-stats-link" onClick={() => setVotersTab(null)}>
            {poll.totalVoters} người đã bình chọn
          </button>
          {poll.closed ? (
            <> · <span style={{ color: '#fa8c16' }}>Đã kết thúc</span></>
          ) : poll.closesAt ? (
            <> · Hết hạn {formatTimeDayMonth(poll.closesAt)}</>
          ) : null}
        </span>

        {canClosePoll ? (
          <Button
            type="link"
            size="small"
            icon={<LockOutlined />}
            onClick={handleConfirmClose}
            style={{ padding: 0, height: 'auto', fontSize: 12 }}
          >
            Khóa
          </Button>
        ) : null}
      </div>
      {votersTab !== undefined ? (
        // Modal portal ra body nhưng sự kiện React vẫn nổi qua cây: chặn chuột phải để không mở menu của tin
        <span onContextMenu={(e) => e.stopPropagation()}>
          <PollVotersModal
            poll={poll}
            roomId={message.roomId}
            userId={userId}
            initialTab={votersTab}
            onClose={() => setVotersTab(undefined)}
            onViewProfile={onViewProfile}
          />
        </span>
      ) : null}
    </div>
  );
}
