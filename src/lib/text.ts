import { UNREAD_BADGE_MAX } from './badgeConstants';

/** Count badge text: above `max` it collapses to "max+" (e.g. "100+") */
export function countLabel(count: number, max = UNREAD_BADGE_MAX): string {
  return count > max ? `${max}+` : String(count);
}

/** Bỏ dấu tiếng Việt (Đ -> d) và viết thường để tìm kiếm không phân biệt dấu. */
export function foldText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase();
}
