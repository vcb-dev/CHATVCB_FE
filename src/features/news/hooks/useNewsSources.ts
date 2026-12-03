import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import { NEWS_FEED_TABS } from '@/lib/newsConstants';

/** Tab Bảng tin của người xem: Nội bộ luôn có, nguồn khác chỉ khi BE báo có bài xem được */
export function useNewsSources() {
  const query = useQuery({ queryKey: queryKeys.newsSources, queryFn: () => api.newsSources() });
  const found = new Set(query.data?.items ?? []);
  return {
    tabs: NEWS_FEED_TABS.filter((tab) => tab.kind === 'internal' || found.has(tab.kind)),
    githubFeeds: query.data?.githubFeeds ?? [],
  };
}
