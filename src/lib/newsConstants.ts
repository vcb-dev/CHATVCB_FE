import type { NewsGithubPeriod, NewsSource, NewsSourceKind } from '@/types';

/** Tên nền tảng nguồn hiện cạnh giờ đăng và trong mục "Mở trên …" */
export const NEWS_SOURCE_LABEL: Record<NewsSource['kind'], string> = {
  facebook: 'Facebook',
  github: 'GitHub',
};

/** Thứ tự tab của Bảng tin; Nội bộ luôn có và mở mặc định, tab khác chỉ hiện khi người xem có bài của nguồn đó */
export const NEWS_FEED_TABS: { kind: NewsSourceKind; label: string }[] = [
  { kind: 'internal', label: 'Nội bộ' },
  { kind: 'facebook', label: NEWS_SOURCE_LABEL.facebook },
  { kind: 'github', label: NEWS_SOURCE_LABEL.github },
];

/** Mốc thời gian của bộ lọc Bảng tin; `days` tính cả hôm nay, `custom` mở ô chọn khoảng ngày */
export type NewsTimePreset = 'all' | 'today' | '7d' | '30d' | 'custom';

export const NEWS_TIME_PRESETS: { value: NewsTimePreset; label: string; days?: number }[] = [
  { value: 'all', label: 'Mọi lúc' },
  { value: 'today', label: 'Hôm nay', days: 1 },
  { value: '7d', label: '7 ngày qua', days: 7 },
  { value: '30d', label: '30 ngày qua', days: 30 },
  { value: 'custom', label: 'Chọn ngày…' },
];

/** Kỳ của bài Trending GitHub trong bộ lọc tab GitHub */
export const NEWS_GITHUB_PERIODS: { value: NewsGithubPeriod; label: string }[] = [
  { value: 'daily', label: 'Hằng ngày' },
  { value: 'weekly', label: 'Hằng tuần' },
];

/** Độ dài tối đa của từ khóa, khớp giới hạn BE */
export const NEWS_SEARCH_MAX = 120;

/** Bảng tin tải 10 bài lúc mở, mỗi lần cuộn gần cuối tải thêm 5; BE nhận tối đa 20 mỗi trang */
export const NEWS_FEED_FIRST_PAGE = 10;
export const NEWS_FEED_MORE_PAGE = 5;
