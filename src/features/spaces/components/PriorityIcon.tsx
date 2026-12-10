import { DoubleRightOutlined, DownOutlined, PauseOutlined, UpOutlined } from '@ant-design/icons';
import { PRIORITY_LABEL } from '@/lib/spacesConstants';
import type { IssuePriority } from '../types';

/** Jira-like priority mark: red arrows up, orange "=", blue arrows down. */
export function PriorityIcon(props: { priority: IssuePriority }) {
  const label = PRIORITY_LABEL[props.priority];
  const className = `space-priority is-${props.priority}`;
  switch (props.priority) {
    case 'highest':
      return <DoubleRightOutlined className={className} rotate={-90} aria-label={label} title={label} />;
    case 'high':
      return <UpOutlined className={className} aria-label={label} title={label} />;
    case 'low':
      return <DownOutlined className={className} aria-label={label} title={label} />;
    case 'lowest':
      return <DoubleRightOutlined className={className} rotate={90} aria-label={label} title={label} />;
    default:
      return <PauseOutlined className={className} rotate={90} aria-label={label} title={label} />;
  }
}
