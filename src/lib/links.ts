import { LINK_LABEL_MAX, TRACKING_PARAM_PREFIXES, TRACKING_PARAMS } from '@/lib/linkConstants';

export const LINK = /https?:\/\/[^\s<>"']+/g;
const TRAILING_PUNCT = /[.,;:!?)*~]+$/;
const URL_PARTS = /^https?:\/\/(?:www\.)?([^/?#]+)([^?#]*)(\?[^#]*)?(#.*)?$/i;

function isTrackingParam(pair: string): boolean {
  const key = pair.split('=')[0].toLowerCase();
  return TRACKING_PARAMS.has(key) || TRACKING_PARAM_PREFIXES.some((prefix) => key.startsWith(prefix));
}

function decodeForDisplay(text: string): string {
  try {
    return decodeURI(text);
  } catch {
    return text;
  }
}

/**
 * Chữ hiển thị gọn cho link thô: bỏ giao thức, www., tham số theo dõi (fbclid, utm_*…), còn dài thì cắt "…".
 * Chỉ để hiện; href vẫn phải là link gốc.
 */
export function shortLinkLabel(url: string): string {
  const m = url.match(URL_PARTS);
  if (!m) return url;
  const [, host, path, query = '', hash = ''] = m;
  const kept = query
    .slice(1)
    .split('&')
    .filter((pair) => pair && !isTrackingParam(pair));
  const label = decodeForDisplay(
    `${host}${path === '/' ? '' : path}${kept.length ? `?${kept.join('&')}` : ''}${hash}`,
  );
  return label.length > LINK_LABEL_MAX ? `${label.slice(0, LINK_LABEL_MAX - 1)}…` : label;
}

export function splitLinkPunct(raw: string): { url: string; punct: string } {
  const m = raw.match(TRAILING_PUNCT);
  if (!m) return { url: raw, punct: '' };
  return {
    url: raw.slice(0, raw.length - m[0].length),
    punct: m[0],
  };
}

/** Tách văn bản thuần thành phần chữ và phần link http(s), không dựng HTML. */
export function textParts(text: string): { text: string; href?: string }[] {
  const parts: { text: string; href?: string }[] = [];
  let last = 0;
  for (const match of text.matchAll(LINK)) {
    const { url, punct } = splitLinkPunct(match[0]);
    if (!url) continue;
    if (match.index > last) parts.push({ text: text.slice(last, match.index) });
    parts.push({ text: shortLinkLabel(url), href: url });
    last = match.index + match[0].length - punct.length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}
