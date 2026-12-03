import { Modal } from 'antd';
import { UserAvatar } from '@/components/UserAvatar';
import type { MessageReaction } from '@/types';

export const REACTION_TAB_ALL = 'all';

type Reactor = { id: string; name: string; avatarUrl?: string; emojis: string[] };

/** One row per person: someone who reacted with several emojis appears once, with all of them. */
function reactorsOf(reactions: MessageReaction[]): Reactor[] {
  const byId = new Map<string, Reactor>();
  for (const reaction of reactions) {
    for (const user of reaction.users) {
      const found = byId.get(user.id);
      if (found) {
        found.emojis.push(reaction.emoji);
      } else {
        byId.set(user.id, { ...user, emojis: [reaction.emoji] });
      }
    }
  }
  return [...byId.values()];
}

/** Popup "Biểu cảm": cột trái là tab (Tất cả + từng emoji), bên phải là danh sách người đã thả. */
export function ReactionUsersModal(props: {
  open: boolean;
  reactions: MessageReaction[];
  tab: string;
  onTabChange: (tab: string) => void;
  onClose: () => void;
}) {
  const all = reactorsOf(props.reactions);
  // Emoji of the open tab may disappear (last person removed it) while the popup is open
  const current = props.reactions.find((r) => r.emoji === props.tab);
  const activeKey = current ? current.emoji : REACTION_TAB_ALL;
  const rows = current ? reactorsOf([current]) : all;
  const tabs = [
    { key: REACTION_TAB_ALL, label: 'Tất cả', count: all.length },
    ...props.reactions.map((r) => ({ key: r.emoji, label: r.emoji, count: r.count })),
  ];

  return (
    <Modal
      open={props.open}
      onCancel={props.onClose}
      title="Biểu cảm"
      footer={null}
      destroyOnHidden
      width={440}
      styles={{
        container: { padding: 0, overflow: 'hidden' },
        header: {
          margin: 0,
          padding: '16px 20px',
          borderBottom: '1px solid var(--ui-border)',
        },
        body: { padding: 0 },
      }}
    >
      <div className="react-users">
        <div className="react-users-tabs" role="tablist">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={tab.key === activeKey}
              className={`react-users-tab${tab.key === activeKey ? ' active' : ''}`}
              onClick={() => props.onTabChange(tab.key)}
            >
              <span className={tab.key === REACTION_TAB_ALL ? undefined : 'react-users-tab-emoji'}>
                {tab.label}
              </span>
              <span>{tab.count}</span>
            </button>
          ))}
        </div>
        <ul className="react-users-list">
          {rows.map((user) => (
            <li key={user.id}>
              <UserAvatar
                size={40}
                className="avatar-initials"
                src={user.avatarUrl}
                name={user.name}
                zoomable={false}
              />
              <span className="react-users-name">{user.name}</span>
              <span className="react-users-emojis">{user.emojis.join('')}</span>
              <span className="react-users-count">{user.emojis.length}</span>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
}
