import type { ReportField, ReportFieldType, ReportPeriod } from '@/types';

export const REPORT_FIELD_TYPE_LABEL: Record<ReportFieldType, string> = {
  text: 'Chữ ngắn',
  paragraph: 'Đoạn văn',
  number: 'Số',
  single: 'Chọn một',
  multi: 'Chọn nhiều',
};

/** Chỉ số 0 = Thứ 2 (weekday 1) … chỉ số 6 = Chủ nhật (weekday 7). */
export const REPORT_WEEKDAY_LABEL = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const;

/** Tên đầy đủ của thứ, cùng chỉ số với REPORT_WEEKDAY_LABEL. */
export const REPORT_WEEKDAY_NAME = [
  'Thứ 2',
  'Thứ 3',
  'Thứ 4',
  'Thứ 5',
  'Thứ 6',
  'Thứ 7',
  'Chủ nhật',
] as const;

/** Các chu kỳ báo cáo cho ô chọn trong form mẫu. */
export const REPORT_PERIOD_OPTIONS: { value: ReportPeriod; label: string }[] = [
  { value: 'daily', label: 'Hằng ngày' },
  { value: 'weekly', label: 'Hằng tuần' },
  { value: 'monthly', label: 'Hằng tháng' },
];

/** Thứ hạn nộp mặc định của báo cáo tuần (5 = Thứ 6). */
export const REPORT_DEFAULT_WEEKLY_DAY = 5;

/** Ngày hạn nộp mặc định của báo cáo tháng (31 = ngày cuối tháng). */
export const REPORT_DEFAULT_MONTH_DAY = 31;

export const REPORT_REMIND_OPTIONS = [
  { value: 0, label: 'Không nhắc' },
  { value: 15, label: '15 phút trước' },
  { value: 30, label: '30 phút trước' },
  { value: 60, label: '60 phút trước' },
] as const;

export const REPORT_DEFAULT_FIELDS: Omit<ReportField, 'id'>[] = [
  { type: 'paragraph', label: 'Hôm nay làm gì', required: true },
  { type: 'paragraph', label: 'Ngày mai làm gì', required: true },
  { type: 'paragraph', label: 'Vướng mắc', required: false },
];

export const REPORT_DEFAULT_DUE_TIME = '18:00';

/** Khoảng ngày mặc định khi xuất Excel (số ngày gần nhất, tính cả hôm nay). */
export const REPORT_EXPORT_DEFAULT_DAYS = 30;

/** Khoảng ngày tối đa của một lần xuất Excel (ngày), khớp BE. */
export const REPORT_EXPORT_MAX_DAYS = 366;

export const REPORT_DEFAULT_WEEKDAYS = [1, 2, 3, 4, 5];
