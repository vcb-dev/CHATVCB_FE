import { DatePicker, Segmented, Select } from 'antd';
import {
  NEWS_GITHUB_PERIODS,
  NEWS_TIME_PRESETS,
  type NewsTimePreset,
} from '@/lib/newsConstants';
import type { NewsGithubPeriod, NewsSources } from '@/types';
import type { NewsTimeFilter } from '../utils/feed';

const { RangePicker } = DatePicker;

type PeriodValue = NewsGithubPeriod | 'all';

const PERIOD_OPTIONS: { value: PeriodValue; label: string }[] = [
  { value: 'all', label: 'Mọi kỳ' },
  ...NEWS_GITHUB_PERIODS,
];

export type NewsGithubFilter = {
  feeds: NewsSources['githubFeeds'];
  feed: string | undefined;
  period: NewsGithubPeriod | undefined;
  onFeedChange: (feed: string | undefined) => void;
  onPeriodChange: (period: NewsGithubPeriod | undefined) => void;
};

/** Hàng lọc dưới tab Bảng tin: thời gian có ở mọi tab, ngôn ngữ + kỳ chỉ ở tab GitHub */
export function NewsFeedFilters(props: {
  time: NewsTimeFilter;
  onTimeChange: (time: NewsTimeFilter) => void;
  github: NewsGithubFilter | null;
}) {
  const { github } = props;
  return (
    <div className="news-feed-filters">
      <Select<NewsTimePreset>
        aria-label="Thời gian"
        value={props.time.preset}
        options={NEWS_TIME_PRESETS.map(({ value, label }) => ({ value, label }))}
        onChange={(preset) => props.onTimeChange({ preset, range: null })}
        style={{ width: 140 }}
      />
      {props.time.preset === 'custom' ? (
        <RangePicker
          format="DD/MM/YYYY"
          placeholder={['Từ ngày', 'Đến ngày']}
          onChange={(values) =>
            props.onTimeChange({
              preset: 'custom',
              range:
                values && values[0] && values[1]
                  ? [values[0].startOf('day').toISOString(), values[1].endOf('day').toISOString()]
                  : null,
            })
          }
        />
      ) : null}
      {github ? (
        <>
          <Select<string>
            aria-label="Ngôn ngữ"
            allowClear
            placeholder="Mọi ngôn ngữ"
            value={github.feed}
            options={github.feeds.map((feed) => ({ value: feed.slug, label: feed.label }))}
            onChange={(feed) => github.onFeedChange(feed ?? undefined)}
            style={{ width: 160 }}
          />
          <Segmented<PeriodValue>
            value={github.period ?? 'all'}
            options={PERIOD_OPTIONS}
            onChange={(value) => github.onPeriodChange(value === 'all' ? undefined : value)}
          />
        </>
      ) : null}
    </div>
  );
}
