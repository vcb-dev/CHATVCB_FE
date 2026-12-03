import { ReadOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { EmptyState } from '@/components/EmptyState';
import { LoadingState } from '@/components/LoadingState';
import { errorText } from '@/lib/errors';
import type { NewsFeedFilter, NewsSourceKind, User } from '@/types';
import { useNewsFeed } from '../hooks/useNewsFeed';
import { NewsFeedRail } from './NewsFeedRail';
import { NewsPostCard } from './NewsPostCard';

export function NewsFeed(props: {
  source: NewsSourceKind;
  filter: NewsFeedFilter;
  /** Đang tìm hoặc lọc: danh sách rỗng báo "không có bài phù hợp" thay vì "chưa có bản tin" */
  filtered: boolean;
  me: User;
  canPublish: boolean;
  canHideGithub: boolean;
  onEdit: (id: string) => void;
}) {
  const query = useNewsFeed(props.source, props.filter);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const layoutRef = useRef<HTMLDivElement>(null);

  // Cuộn tới bài rồi nháy viền để mắt bắt được bài vừa chọn ở cột phải
  const jumpTo = useCallback((postId: string) => {
    const card = layoutRef.current?.querySelector<HTMLElement>(`.news-post-card[data-feed-id="${postId}"]`);
    if (!card) {
      return;
    }
    card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    card.classList.remove('is-flash');
    void card.offsetWidth;
    card.classList.add('is-flash');
    card.addEventListener('animationend', () => card.classList.remove('is-flash'), { once: true });
  }, []);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    const body = sentinel?.closest('.ui-module-body') ?? document.querySelector('.ui-module-body');
    if (body) {
      body.scrollTop = 0;
    }
  }, [props.filter]);

  const { hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = query;

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    const root = sentinel.closest('.ui-module-body');
    const observer = new IntersectionObserver(
      (entries) => {
        const first = entries[0];
        if (first?.isIntersecting && hasNextPage && !isFetchingNextPage && !isFetchNextPageError) {
          void fetchNextPage();
        }
      },
      {
        root,
        rootMargin: '0px 0px 600px 0px',
      },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage]);

  const posts = useMemo(
    () => query.data?.pages.flatMap((page) => page.items) ?? [],
    [query.data],
  );

  if (query.isLoading) {
    return <LoadingState />;
  }

  if (query.isError && !isFetchNextPageError) {
    return (
      <div className="news-state">
        <p>{errorText(query.error, 'Không tải được bản tin.')}</p>
        <Button onClick={() => void query.refetch()}>Thử lại</Button>
      </div>
    );
  }

  if (!posts.length) {
    return (
      <EmptyState
        icon={<ReadOutlined />}
        title={props.filtered ? 'Không có bài phù hợp' : 'Chưa có bản tin'}
      />
    );
  }

  return (
    <div className="news-feed">
      <div ref={layoutRef} className="news-feed-layout">
        <div className="news-column">
          {posts.map((post) => (
            <NewsPostCard
              key={post.id}
              post={post}
              me={props.me}
              canPublish={props.canPublish}
              canHideGithub={props.canHideGithub}
              onEdit={props.onEdit}
            />
          ))}
          {isFetchNextPageError ? (
            <div className="news-feed-error">
              Không tải thêm được.{' '}
              <button
                type="button"
                className="news-link-button"
                onClick={() => void fetchNextPage()}
              >
                Thử lại
              </button>
            </div>
          ) : null}
          <div ref={sentinelRef} className="news-feed-sentinel" />
        </div>
        <NewsFeedRail posts={posts} onJump={jumpTo} />
      </div>
    </div>
  );
}
