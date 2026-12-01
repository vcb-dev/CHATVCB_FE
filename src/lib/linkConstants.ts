// Hằng số rút gọn chữ hiển thị của link thô trong tin chat / Bản tin (src/lib/links.ts).
// Chỉ đổi chữ hiện ra: href luôn là link gốc người gửi dán.

/** Dài hơn số ký tự này (sau khi bỏ giao thức, www., tham số theo dõi) thì cắt và thêm "…" */
export const LINK_LABEL_MAX = 50;

/** Tham số theo dõi quảng cáo / chia sẻ, không mang nội dung trang nên bỏ khỏi chữ hiển thị */
export const TRACKING_PARAMS = new Set([
  'fbclid',
  'gclid',
  'dclid',
  'gbraid',
  'wbraid',
  'msclkid',
  'yclid',
  'twclid',
  'ttclid',
  'li_fat_id',
  'igshid',
  'igsh',
  'si',
  'mc_cid',
  'mc_eid',
  '_ga',
  '_gl',
  'ref_src',
]);

/** Mọi tham số bắt đầu bằng các tiền tố này cũng là theo dõi (utm_source, utm_medium, …) */
export const TRACKING_PARAM_PREFIXES = ['utm_'];
