import { FacebookFilled, GithubOutlined } from '@ant-design/icons';
import type { NewsSource } from '@/types';

export function NewsSourceIcon(props: { kind: NewsSource['kind'] }) {
  return props.kind === 'github' ? <GithubOutlined /> : <FacebookFilled />;
}
