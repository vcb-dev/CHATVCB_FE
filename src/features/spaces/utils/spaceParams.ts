import { ISSUE_PARAM, SPACE_PARAM } from '@/lib/spacesConstants';
import type { SpaceTarget } from '../types';

/**
 * Reads `?space=<id>&issue=<id>` (push notification opened with the app closed, or a shared link)
 * and removes it from the address bar so a reload does not reopen it.
 * Call it in a useState initializer: useWorkspace's mount effect wipes the whole query string.
 */
export function takeSpaceParams(): SpaceTarget | null {
  const params = new URLSearchParams(window.location.search);
  const spaceId = params.get(SPACE_PARAM);
  if (!spaceId) {
    return null;
  }
  const issueId = params.get(ISSUE_PARAM) || undefined;
  params.delete(SPACE_PARAM);
  params.delete(ISSUE_PARAM);
  const search = params.toString();
  window.history.replaceState(
    window.history.state,
    '',
    `${window.location.pathname}${search ? `?${search}` : ''}${window.location.hash}`,
  );
  return { spaceId, issueId };
}
