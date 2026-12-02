import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { api } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import { NEWS_FEED_FIRST_PAGE, NEWS_FEED_MORE_PAGE } from '@/lib/newsConstants';
import type { NewsFeedFilter, NewsFeedPage, NewsSourceKind } from '@/types';

export function useNewsFeed(source: NewsSourceKind, filter: NewsFeedFilter) {
  return useInfiniteQuery<NewsFeedPage>({
    queryKey: queryKeys.newsFeed(source, filter),
    queryFn: ({ pageParam }) =>
      api.newsPosts({
        cursor: pageParam as string | undefined,
        // Trang đầu không có cursor; tải lại cả feed (socket) cũng dùng lại đúng cursor nên số bài mỗi trang không đổi
        limit: pageParam ? NEWS_FEED_MORE_PAGE : NEWS_FEED_FIRST_PAGE,
        source,
        ...filter,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    // Đang gõ tìm hay đổi bộ lọc thì giữ danh sách cũ tới khi có kết quả, không nháy về trạng thái tải
    placeholderData: keepPreviousData,
  });
}
