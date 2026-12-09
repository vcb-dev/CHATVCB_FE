import { spaceColor } from '@/lib/spacesConstants';

/** Square letter avatar of a space, coloured by its key (like Jira's space icon). */
export function SpaceAvatar(props: { spaceKey: string; name: string; size?: number }) {
  const size = props.size ?? 24;
  const color = spaceColor(props.spaceKey);
  return (
    <span
      className="space-avatar"
      aria-hidden
      style={{ width: size, height: size, fontSize: size * 0.5, background: color.bg, color: color.fg }}
    >
      {(props.name.trim()[0] ?? props.spaceKey[0] ?? '?').toUpperCase()}
    </span>
  );
}
