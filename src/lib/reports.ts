import { REPORT_WEEKDAY_LABEL } from '@/lib/reportConstants';
import type { ReportAnswer, ReportPeriod, ReportTemplateView } from '@/types';

const VN_OFFSET_MS = 420 * 60_000;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Khoá ngày hôm nay "YYYY-MM-DD" theo giờ Việt Nam (UTC+7 cố định). */
export function vnTodayKey(): string {
  const shifted = new Date(Date.now() + VN_OFFSET_MS);
  return `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(shifted.getUTCDate())}`;
}

/** Khoá kỳ (ngày đầu kỳ "YYYY-MM-DD", giờ VN) đang chứa hôm nay: ngày / Thứ 2 / ngày 01. */
export function currentPeriodKey(period: ReportPeriod): string {
  const today = vnTodayKey();
  if (period === 'monthly') {
    return `${today.slice(0, 7)}-01`;
  }
  if (period === 'weekly') {
    const [y, m, d] = today.split('-').map(Number);
    const utc = new Date(Date.UTC(y, m - 1, d));
    utc.setUTCDate(utc.getUTCDate() - ((utc.getUTCDay() + 6) % 7));
    return `${utc.getUTCFullYear()}-${pad2(utc.getUTCMonth() + 1)}-${pad2(utc.getUTCDate())}`;
  }
  return today;
}

/** Chữ đầu dòng mẫu trong cột phải theo chu kỳ. */
export function periodWord(period: ReportPeriod): 'Hôm nay' | 'Tuần này' | 'Tháng này' {
  if (period === 'weekly') {
    return 'Tuần này';
  }
  if (period === 'monthly') {
    return 'Tháng này';
  }
  return 'Hôm nay';
}

/** "Báo cáo ngày 27/11" | "Báo cáo tuần 23/11–29/11" | "Báo cáo tháng 11/2026". */
export function periodTitle(period: ReportPeriod, label: string): string {
  if (period === 'weekly') {
    return `Báo cáo tuần ${label}`;
  }
  if (period === 'monthly') {
    return `Báo cáo tháng ${label}`;
  }
  return `Báo cáo ngày ${label}`;
}

/** Cộng/trừ ngày cho khoá "YYYY-MM-DD". */
export function addDays(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + days));
  return `${utc.getUTCFullYear()}-${pad2(utc.getUTCMonth() + 1)}-${pad2(utc.getUTCDate())}`;
}

/** Số ngày từ `from` tới `to` (khoá "YYYY-MM-DD"). */
export function daysBetween(from: string, to: string): number {
  return (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000;
}

/** Định dạng "YYYY-MM-DD" thành "dd/mm". */
export function dayMonth(dateKey: string): string {
  const [, m, d] = dateKey.split('-');
  return `${d}/${m}`;
}

export function formatAnswer(a: ReportAnswer): string {
  return Array.isArray(a.value) ? a.value.join(', ') : String(a.value);
}

function weekdayLabelOf(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const idx = utcDay === 0 ? 6 : utcDay - 1;
  return REPORT_WEEKDAY_LABEL[idx];
}

/** Hạn của kỳ hiện tại: "18:00" (ngày), "T6 18:00" (tuần), "30/11 18:00" (tháng). */
function dueLabel(period: ReportPeriod, dueAt: string, dueTime: string): string {
  if (period === 'daily') {
    return dueTime;
  }
  const shifted = new Date(new Date(dueAt).getTime() + VN_OFFSET_MS);
  const dueKey = `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(shifted.getUTCDate())}`;
  const day = period === 'weekly' ? weekdayLabelOf(dueKey) : dayMonth(dueKey);
  return `${day} ${dueTime}`;
}

export function todayLabel(t: ReportTemplateView): string {
  if (t.pausedAt) {
    return 'Tạm dừng';
  }
  if (t.today) {
    return `${periodWord(t.period)} ${t.today.submittedCount}/${t.today.requiredCount} · hạn ${dueLabel(t.period, t.today.dueAt, t.dueTime)}`;
  }
  if (t.nextDate) {
    return `Kỳ sau: ${weekdayLabelOf(t.nextDate)} ${dayMonth(t.nextDate)}`;
  }
  return 'Không có lịch';
}

export function newFieldId(): string {
  return crypto.randomUUID().slice(0, 8);
}
