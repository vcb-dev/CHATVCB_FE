import { EditOutlined } from '@ant-design/icons';
import { useQueryClient } from '@tanstack/react-query';
import { Button, Input, message } from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import { P, can } from '@/lib/access';
import { errorText } from '@/lib/errors';
import { NEWS_SEARCH_MAX } from '@/lib/newsConstants';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import type { NewsFeedFilter, NewsGithubPeriod, NewsSourceKind, User } from '@/types';
import { NewsComposer } from './components/NewsComposer';
import { NewsDraftList } from './components/NewsDraftList';
import { NewsFacebookPages } from './components/NewsFacebookPages';
import { NewsFeed } from './components/NewsFeed';
import { NewsFeedFilters } from './components/NewsFeedFilters';
import { useNewsSources } from './hooks/useNewsSources';
import { newsTimeRange, type NewsTimeFilter } from './utils/feed';
import { ModuleLayout } from '@/components/ModuleLayout';
import { PageHeader } from '@/components/PageHeader';

/** BE chuyển về `?workspace=news&facebook=ok|error` sau khi kết nối; useWorkspace xóa query trong effect của trang cha, nên đọc ngay lúc render đầu */
function facebookReturn(): string | null {
  return new URLSearchParams(window.location.search).get('facebook');
}

/** Tab quản lý có key riêng; còn lại là tab Bảng tin theo nguồn bài */
type View = { name: 'feed'; source: NewsSourceKind } | { name: 'drafts' } | { name: 'facebook' };

const FEED_VIEW: View = { name: 'feed', source: 'internal' };

/** Key tab nguồn có tiền tố, vì nguồn `facebook` trùng key tab quản lý Page Facebook */
const FEED_TAB_PREFIX = 'feed:';

export function NewsPage({
  user,
  onDirtyChange,
}: {
  user: User;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const canPublish = can(user, P.news.publish);
  const canFacebook = can(user, P.news.facebook);
  const canHideGithub = can(user, P.news.github);
  const [view, setView] = useState<View>(() =>
    canFacebook && facebookReturn() ? { name: 'facebook' } : FEED_VIEW,
  );
  const { tabs: feedTabs, githubFeeds } = useNewsSources();
  // Từ khóa và thời gian giữ nguyên khi đổi tab; ngôn ngữ + kỳ chỉ áp ở tab GitHub
  const [searchText, setSearchText] = useState('');
  const search = useDebouncedValue(searchText.trim());
  const [time, setTime] = useState<NewsTimeFilter>({ preset: 'all', range: null });
  const [githubFeed, setGithubFeed] = useState<string>();
  const [githubPeriod, setGithubPeriod] = useState<NewsGithubPeriod>();
  const [creating, setCreating] = useState(false);
  /** Id bài đang mở trong hộp đăng bài; hộp nằm đè lên màn đang xem nên không cần đổi view */
  const [composing, setComposing] = useState<string | null>(null);

  useEffect(() => {
    void api
      .markNewsSeen()
      .then(async () => {
        // Hủy cả lần đếm đang chạy dở, kẻo nó trả về số cũ sau khi đã về 0
        await queryClient.cancelQueries({ queryKey: queryKeys.newsUnread });
        queryClient.setQueryData(queryKeys.newsUnread, { count: 0 });
      })
      .catch(() => undefined);
  }, [queryClient]);

  useEffect(() => {
    const result = facebookReturn();
    if (result === 'ok') {
      const pages = Number(new URLSearchParams(window.location.search).get('pages') ?? 0);
      void message.success({
        key: 'facebook-connect',
        content: pages ? `Đã kết nối ${pages} Page. Bật "Tự đăng" cho Page muốn dùng.` : 'Tài khoản này không quản lý Page nào.',
      });
    } else if (result === 'error') {
      void message.error({ key: 'facebook-connect', content: 'Không kết nối được Facebook. Thử lại.' });
    }
  }, []);

  const editPost = useCallback((id: string) => setComposing(id), []);

  async function writePost() {
    setCreating(true);
    try {
      const post = await api.createNewsPost();
      setComposing(post.id);
    } catch (err) {
      void message.error(errorText(err, 'Không tạo được bài.'));
    } finally {
      setCreating(false);
    }
  }

  // Lớp phủ của hộp đăng bài chặn cả màn, nên đổi mục không cần hỏi bỏ thay đổi
  const handleTabChange = (key: string) => {
    if (key === 'facebook') {
      setView({ name: 'facebook' });
    } else if (key === 'drafts') {
      setView({ name: 'drafts' });
    } else if (key.startsWith(FEED_TAB_PREFIX)) {
      setView({ name: 'feed', source: key.slice(FEED_TAB_PREFIX.length) as NewsSourceKind });
    }
  };

  // Tab nguồn đang mở biến mất (vd vừa ẩn bài GitHub cuối cùng) thì quay về Nội bộ
  const feedSource =
    view.name === 'feed' && feedTabs.some((tab) => tab.kind === view.source)
      ? view.source
      : 'internal';

  const filter = useMemo<NewsFeedFilter>(
    () => ({
      ...(search ? { q: search } : {}),
      ...newsTimeRange(time),
      ...(feedSource === 'github' ? { feed: githubFeed, period: githubPeriod } : {}),
    }),
    [search, time, feedSource, githubFeed, githubPeriod],
  );
  const filtered = Object.values(filter).some(Boolean);

  // Người chỉ đọc mà chỉ có tab Nội bộ thì PageHeader tự ẩn hàng tab
  const header = (
    <PageHeader
      title="Bản tin"
      actions={
        canPublish ? (
          <Button
            type="primary"
            icon={<EditOutlined />}
            loading={creating}
            onClick={() => void writePost()}
          >
            Viết bài
          </Button>
        ) : undefined
      }
      tabs={{
        items: [
          ...feedTabs.map((tab) => ({ key: `${FEED_TAB_PREFIX}${tab.kind}`, label: tab.label })),
          ...(canPublish ? [{ key: 'drafts', label: 'Nháp' }] : []),
          ...(canFacebook ? [{ key: 'facebook', label: 'Page Facebook' }] : []),
        ],
        activeKey: view.name === 'feed' ? `${FEED_TAB_PREFIX}${feedSource}` : view.name,
        onChange: handleTabChange,
      }}
      tabsExtra={
        view.name === 'feed' ? (
          <Input.Search
            allowClear
            placeholder="Tìm trong bản tin"
            maxLength={NEWS_SEARCH_MAX}
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            style={{ width: 240 }}
          />
        ) : undefined
      }
    >
      {view.name === 'feed' ? (
        <NewsFeedFilters
          time={time}
          onTimeChange={setTime}
          github={
            feedSource === 'github'
              ? {
                  feeds: githubFeeds,
                  feed: githubFeed,
                  period: githubPeriod,
                  onFeedChange: setGithubFeed,
                  onPeriodChange: setGithubPeriod,
                }
              : null
          }
        />
      ) : null}
    </PageHeader>
  );

  const composer = composing ? (
    <NewsComposer
      key={composing}
      postId={composing}
      onDirtyChange={onDirtyChange}
      onClose={() => {
        void queryClient.invalidateQueries({ queryKey: queryKeys.newsLibrary });
        setComposing(null);
      }}
      onPublished={() => {
        setComposing(null);
        setView(FEED_VIEW);
      }}
    />
  ) : null;

  if (view.name === 'facebook') {
    return (
      <>
        <ModuleLayout header={header}>
          <div className="news-column">
            <NewsFacebookPages />
          </div>
        </ModuleLayout>
        {composer}
      </>
    );
  }

  return (
    <>
      <ModuleLayout header={header}>
        {view.name === 'feed' ? (
          <NewsFeed
            key={feedSource}
            source={feedSource}
            filter={filter}
            filtered={filtered}
            me={user}
            canPublish={canPublish}
            canHideGithub={canHideGithub}
            onEdit={editPost}
          />
        ) : (
          <div className="news-column">
            <NewsDraftList onOpen={setComposing} />
          </div>
        )}
      </ModuleLayout>
      {composer}
    </>
  );
}
