/** Palette shared by the pen and the text tool (image editor in the chat image viewer). */
export const EDIT_COLORS = [
  '#ffffff',
  '#000000',
  '#f02849',
  '#ff8a00',
  '#f7d000',
  '#31a24c',
  '#0084ff',
  '#8b5cf6',
  '#ec4899',
] as const;

export const EDIT_DEFAULT_COLOR = '#f02849';

/** Pen widths as a fraction of the shorter edge of the shown image (small / medium / large). */
export const EDIT_PEN_SIZES = [0.006, 0.012, 0.024] as const;

/** Text heights as a fraction of the shorter edge of the shown image (small / medium / large). */
export const EDIT_TEXT_SIZES = [0.045, 0.07, 0.1] as const;

export const EDIT_DEFAULT_SIZE = 1;

/** Brightness / contrast / saturation sliders, in percent (100 = unchanged). */
export const EDIT_ADJUST_RANGE = {
  brightness: { min: 50, max: 150 },
  contrast: { min: 50, max: 150 },
  saturation: { min: 0, max: 200 },
} as const;

/** Smallest crop box on screen (CSS px), so the corner handles stay usable. */
export const EDIT_MIN_CROP_PX = 40;

/** Larger images are scaled down before editing (iOS Safari refuses canvases over ~16.7 MP). */
export const EDIT_MAX_EDGE = 4096;

export const EDIT_JPEG_QUALITY = 0.92;

export const EDIT_TEXT_MAX_LENGTH = 200;

export const EDIT_FONT_FAMILY = '"Be Vietnam Pro", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';
