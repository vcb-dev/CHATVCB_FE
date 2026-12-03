import { Tooltip } from 'antd';
import { useState } from 'react';
import type { MessageReaction } from '@/types';
import { REACTION_TAB_ALL, ReactionUsersModal } from './ReactionUsersModal';

export function ReactionSummary(props: { reactions: MessageReaction[]; myId: string }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState(REACTION_TAB_ALL);
  const activeReactions = props.reactions.filter((r) => r.count > 0);
  if (activeReactions.length === 0) {
    return null;
  }

  return (
    // The popup is a portal but React events still bubble to the message row: stop them here
    <div className="react-summary" onClick={(e) => e.stopPropagation()}>
      {activeReactions.map((r) => {
        const isMine = r.userIds.includes(props.myId);
        const names = r.users.map((u) => u.name).join(', ') || `${r.count} người`;
        return (
          <Tooltip title={names} key={r.emoji}>
            <button
              type="button"
              className={`react-pill ${isMine ? 'mine' : ''}`}
              onClick={() => {
                setTab(REACTION_TAB_ALL);
                setOpen(true);
              }}
            >
              <span className="react-pill-emoji">{r.emoji}</span>
              <span className="react-pill-count">{r.count}</span>
            </button>
          </Tooltip>
        );
      })}
      <ReactionUsersModal
        open={open}
        reactions={activeReactions}
        tab={tab}
        onTabChange={setTab}
        onClose={() => setOpen(false)}
      />
    </div>
  );
}
