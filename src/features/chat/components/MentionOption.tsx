import { RobotOutlined } from '@ant-design/icons';
import { UserAvatar } from '@/components/UserAvatar';
import type { MentionKind, MentionPerson } from '../utils/mentions';

/**
 * Một dòng trong popup @ kiểu Zalo: avatar + tên (biệt danh trong nhóm, không có thì họ tên).
 * Dòng đặc biệt (@all, trợ lý AI) thêm `· @từ khoá` màu xanh sau mô tả.
 */
export function MentionOption(props: { label: string; hint?: string; kind: MentionKind; person?: MentionPerson }) {
  const { kind, person } = props;
  return (
    <span className="mention-option">
      {kind === 'person' ? (
        <UserAvatar size={32} src={person?.avatarUrl} name={person?.name || props.label} zoomable={false} />
      ) : (
        <UserAvatar
          size={32}
          className={`mention-option-ico is-${kind}`}
          icon={kind === 'all' ? <span className="mention-option-at">@</span> : <RobotOutlined />}
          zoomable={false}
        />
      )}
      <span className="mention-option-label">
        {props.label}
        {props.hint ? (
          <>
            <span className="mention-option-dot">·</span>
            <span className="mention-option-hint">{props.hint}</span>
          </>
        ) : null}
      </span>
    </span>
  );
}
