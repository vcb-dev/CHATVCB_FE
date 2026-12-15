import { Avatar } from 'antd';
import { type ReactNode, useMemo } from 'react';
import { UserAvatar } from '@/components/UserAvatar';
import { NEWS_SOURCE_LABEL } from '@/lib/newsConstants';
import type { NewsBlock, NewsImage, NewsVideo } from '@/types';
import { feedImages, feedVideos, type NewsPostAuthor } from '../utils/feed';
import { NewsImageGrid } from './NewsImageGrid';
import { NewsPostText } from './NewsPostText';
import { NewsSourceIcon } from './NewsSourceIcon';

export function NewsPostView(props: {
  author: NewsPostAuthor;
  timeLabel: string;
  timeTitle?: string;
  title: string;
  blocks: NewsBlock[];
  images: NewsImage[];
  cover: NewsImage | null;
  videos?: NewsVideo[];
  menu?: ReactNode;
}) {
  const { author, timeLabel, timeTitle, title, blocks, images, cover, menu } = props;
  const videos = props.videos;

  const fImages = useMemo(
    () => feedImages({ cover, blocks, images }),
    [cover, blocks, images],
  );
  const fVideos = useMemo(() => feedVideos(blocks, videos ?? []), [blocks, videos]);

  return (
    <article className="news-post-view">
      <div className="news-post-head">
        <div className="news-post-head-left">
          {author.source ? (
            <Avatar
              size={40}
              className={
                author.source.kind === 'github'
                  ? 'news-post-gh-avatar'
                  : 'news-post-fb-avatar'
              }
              icon={<NewsSourceIcon kind={author.source.kind} />}
            />
          ) : (
            <UserAvatar
              size={40}
              src={author.avatarUrl}
              name={author.name}
            />
          )}
          <div className="news-post-meta">
            <div className="news-post-author">{author.name}</div>
            <div className="news-post-time" title={timeTitle}>
              {timeLabel}
              {author.source ? (
                <>
                  {' · '}
                  <a
                    href={author.source.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {NEWS_SOURCE_LABEL[author.source.kind]}
                  </a>
                </>
              ) : null}
            </div>
          </div>
        </div>
        {menu ? <div className="news-post-menu">{menu}</div> : null}
      </div>

      <NewsPostText title={title} blocks={blocks} />

      {fImages.length > 0 ? <NewsImageGrid images={fImages} /> : null}

      {fVideos.map((video) => (
        <video
          key={video.id}
          className="news-post-video"
          src={video.url}
          poster={video.posterUrl}
          controls
          playsInline
          preload="metadata"
        />
      ))}
    </article>
  );
}
