import { NEWS_TIME_PRESETS, type NewsTimePreset } from '@/lib/newsConstants';
import type {
  NewsBlock,
  NewsCard,
  NewsFeedFilter,
  NewsImage,
  NewsPost,
  NewsSource,
  NewsVideo,
} from '@/types';

export const NEWS_GRID_MAX = 5;

export type FeedImage = {
  image: NewsImage;
  caption: string;
};

export function feedImages(
  post: Pick<NewsPost, 'cover' | 'blocks' | 'images'>,
): FeedImage[] {
  const imagesById = new Map<string, NewsImage>();
  for (const img of post.images) {
    imagesById.set(img.id, img);
  }
  if (post.cover) {
    imagesById.set(post.cover.id, post.cover);
  }

  const captionById = new Map<string, string>();
  const orderedIds: string[] = [];
  const seen = new Set<string>();

  if (post.cover) {
    seen.add(post.cover.id);
    orderedIds.push(post.cover.id);
  }

  for (const block of post.blocks) {
    if (block.type === 'image' && imagesById.has(block.imageId)) {
      if (!captionById.has(block.imageId)) {
        captionById.set(block.imageId, block.caption);
      }
      if (!seen.has(block.imageId)) {
        seen.add(block.imageId);
        orderedIds.push(block.imageId);
      }
    }
  }

  return orderedIds.map((id) => ({
    image: imagesById.get(id)!,
    caption: captionById.get(id) ?? '',
  }));
}

/** Video theo thứ tự khối trong bài */
export function feedVideos(blocks: NewsBlock[], videos: NewsVideo[]): NewsVideo[] {
  const byId = new Map(videos.map((video) => [video.id, video]));
  return blocks.flatMap((block) =>
    block.type === 'video' && byId.has(block.videoId) ? [byId.get(block.videoId)!] : [],
  );
}

export type NewsPostAuthor = {
  name: string;
  avatarUrl: string;
  source: { kind: NewsSource['kind']; url: string } | null;
};

export function postAuthor(
  post: Pick<NewsCard, 'author' | 'source'>,
): NewsPostAuthor {
  return {
    name: post.source?.name ?? post.author?.name ?? 'Người dùng cũ',
    avatarUrl: post.source ? '' : post.author?.avatarUrl ?? '',
    source: post.source ? { kind: post.source.kind, url: post.source.url } : null,
  };
}

export type NewsTimeFilter = { preset: NewsTimePreset; range: [string, string] | null };

/** Mốc theo giờ máy người xem; "7 ngày qua" tính từ 0 giờ của 6 ngày trước tới giờ */
export function newsTimeRange(time: NewsTimeFilter): Pick<NewsFeedFilter, 'from' | 'to'> {
  if (time.preset === 'custom') {
    return time.range ? { from: time.range[0], to: time.range[1] } : {};
  }
  const days = NEWS_TIME_PRESETS.find((item) => item.value === time.preset)?.days;
  if (!days) {
    return {};
  }
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (days - 1));
  return { from: start.toISOString() };
}
