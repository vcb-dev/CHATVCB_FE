/**
 * Image editor math (no DOM). Everything the user adds (strokes, texts) and the crop box are stored in
 * source-image pixels, so rotating, flipping or cropping later keeps drawings glued to the photo.
 * One affine matrix maps source pixels to the view (crop -> flip -> rotate -> scale); the screen and the
 * export use the same matrix, so what you see is what gets saved.
 */
import type { Rotation } from './avatarCrop';

export type { Rotation };

export type Point = { x: number; y: number };

export type Rect = { x: number; y: number; w: number; h: number };

/** Canvas-style affine matrix: x' = a*x + c*y + e, y' = b*x + d*y + f. */
export type Matrix = { a: number; b: number; c: number; d: number; e: number; f: number };

/** Percentages, 100 = unchanged. `grayscale` overrides `saturation`. */
export type Adjust = { brightness: number; contrast: number; saturation: number; grayscale: boolean };

/** `width` in source pixels; `erase` removes earlier strokes (not the photo). */
export type Stroke = { color: string; width: number; erase: boolean; points: Point[] };

/** Centre `x`, `y` and height `size` in source pixels; text always stays upright on screen. */
export type TextItem = { id: string; text: string; color: string; size: number; x: number; y: number };

export type EditState = {
  crop: Rect;
  rotation: Rotation;
  /** Mirror applied in source space, before the rotation. */
  flipX: boolean;
  adjust: Adjust;
  strokes: Stroke[];
  texts: TextItem[];
};

export type CropHandle = 'move' | 'nw' | 'ne' | 'sw' | 'se';

export const NEUTRAL_ADJUST: Adjust = { brightness: 100, contrast: 100, saturation: 100, grayscale: false };

export function initialEditState(width: number, height: number): EditState {
  return {
    crop: { x: 0, y: 0, w: width, h: height },
    rotation: 0,
    flipX: false,
    adjust: NEUTRAL_ADJUST,
    strokes: [],
    texts: [],
  };
}

export function isNeutralAdjust(adjust: Adjust): boolean {
  return (
    !adjust.grayscale && adjust.brightness === 100 && adjust.contrast === 100 && adjust.saturation === 100
  );
}

/** Size of a `w` x `h` box once rotated. */
export function orientedSize(w: number, h: number, rotation: Rotation): { w: number; h: number } {
  return rotation % 180 === 0 ? { w, h } : { w: h, h: w };
}

/** Point inside a `w` x `h` box -> the same point after mirroring (optional) then turning clockwise. */
export function orientPoint(p: Point, w: number, h: number, rotation: Rotation, flipX: boolean): Point {
  const x = flipX ? w - p.x : p.x;
  const y = p.y;
  switch (rotation) {
    case 90:
      return { x: h - y, y: x };
    case 180:
      return { x: w - x, y: h - y };
    case 270:
      return { x: y, y: w - x };
    default:
      return { x, y };
  }
}

/** `m` after `n` (apply `n` first). */
export function multiply(m: Matrix, n: Matrix): Matrix {
  return {
    a: m.a * n.a + m.c * n.b,
    b: m.b * n.a + m.d * n.b,
    c: m.a * n.c + m.c * n.d,
    d: m.b * n.c + m.d * n.d,
    e: m.a * n.e + m.c * n.f + m.e,
    f: m.b * n.e + m.d * n.f + m.f,
  };
}

export function applyMatrix(m: Matrix, p: Point): Point {
  return { x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f };
}

export function invertMatrix(m: Matrix): Matrix {
  const det = m.a * m.d - m.b * m.c;
  const a = m.d / det;
  const b = -m.b / det;
  const c = -m.c / det;
  const d = m.a / det;
  return { a, b, c, d, e: -(a * m.e + c * m.f), f: -(b * m.e + d * m.f) };
}

/** Source pixels -> view pixels for the part `region` of the image, at `scale` view px per source px. */
export function viewMatrix(region: Rect, rotation: Rotation, flipX: boolean, scale: number): Matrix {
  const origin = orientPoint({ x: 0, y: 0 }, region.w, region.h, rotation, flipX);
  const alongX = orientPoint({ x: 1, y: 0 }, region.w, region.h, rotation, flipX);
  const alongY = orientPoint({ x: 0, y: 1 }, region.w, region.h, rotation, flipX);
  const orient: Matrix = {
    a: alongX.x - origin.x,
    b: alongX.y - origin.y,
    c: alongY.x - origin.x,
    d: alongY.y - origin.y,
    e: origin.x,
    f: origin.y,
  };
  const shift: Matrix = { a: 1, b: 0, c: 0, d: 1, e: -region.x, f: -region.y };
  const zoom: Matrix = { a: scale, b: 0, c: 0, d: scale, e: 0, f: 0 };
  return multiply(zoom, multiply(orient, shift));
}

/** Axis-aligned rect through a matrix made only of 90-degree turns, mirrors, scale and shifts. */
export function mapRect(m: Matrix, r: Rect): Rect {
  const p = applyMatrix(m, { x: r.x, y: r.y });
  const q = applyMatrix(m, { x: r.x + r.w, y: r.y + r.h });
  return { x: Math.min(p.x, q.x), y: Math.min(p.y, q.y), w: Math.abs(q.x - p.x), h: Math.abs(q.y - p.y) };
}

/** Turn the shown image 90 degrees clockwise. */
export function rotateClockwise(state: EditState): EditState {
  return { ...state, rotation: ((state.rotation + 90) % 360) as Rotation };
}

/**
 * Mirror the shown image left-right. A view mirror H after rotation R equals R(-r) after a source mirror,
 * so the rotation flips sign and the source mirror toggles.
 */
export function flipHorizontal(state: EditState): EditState {
  return { ...state, rotation: ((360 - state.rotation) % 360) as Rotation, flipX: !state.flipX };
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/**
 * Drag a crop box (view pixels) by `dx`, `dy` from where it was at pointer-down. Keeps it inside
 * `bounds` and at least `min` px on each side.
 */
export function dragCrop(
  start: Rect,
  handle: CropHandle,
  dx: number,
  dy: number,
  bounds: { w: number; h: number },
  min: number,
): Rect {
  if (handle === 'move') {
    return {
      x: clamp(start.x + dx, 0, bounds.w - start.w),
      y: clamp(start.y + dy, 0, bounds.h - start.h),
      w: start.w,
      h: start.h,
    };
  }
  const minW = Math.min(min, bounds.w);
  const minH = Math.min(min, bounds.h);
  let left = start.x;
  let top = start.y;
  let right = start.x + start.w;
  let bottom = start.y + start.h;
  if (handle === 'nw' || handle === 'sw') {
    left = clamp(left + dx, 0, right - minW);
  } else {
    right = clamp(right + dx, left + minW, bounds.w);
  }
  if (handle === 'nw' || handle === 'ne') {
    top = clamp(top + dy, 0, bottom - minH);
  } else {
    bottom = clamp(bottom + dy, top + minH, bounds.h);
  }
  return { x: left, y: top, w: right - left, h: bottom - top };
}

/** Round a crop box to whole source pixels and keep it inside the image (at least 1 x 1). */
export function snapCrop(r: Rect, width: number, height: number): Rect {
  const x = clamp(Math.round(r.x), 0, width - 1);
  const y = clamp(Math.round(r.y), 0, height - 1);
  const right = clamp(Math.round(r.x + r.w), x + 1, width);
  const bottom = clamp(Math.round(r.y + r.h), y + 1, height);
  return { x, y, w: right - x, h: bottom - y };
}

export function isFullCrop(crop: Rect, width: number, height: number): boolean {
  return crop.x === 0 && crop.y === 0 && crop.w === width && crop.h === height;
}

/** Same chain as CSS `filter`, so the live preview (CSS) and the export (pixels) match. */
export function adjustFilter(adjust: Adjust): string {
  const saturation = adjust.grayscale ? 0 : adjust.saturation;
  return `brightness(${adjust.brightness}%) contrast(${adjust.contrast}%) saturate(${saturation}%)`;
}

function unit(value: number) {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

/**
 * Apply brightness, contrast then saturation in place to RGBA pixels, with the formulas of the CSS
 * filter functions (each step clamped to 0..1, as filter primitives do). Alpha is untouched.
 */
export function applyAdjust(data: Uint8ClampedArray, adjust: Adjust): void {
  const brightness = adjust.brightness / 100;
  const contrast = adjust.contrast / 100;
  const s = adjust.grayscale ? 0 : adjust.saturation / 100;
  const lut = new Float32Array(256);
  for (let v = 0; v < 256; v += 1) {
    lut[v] = unit((unit((v / 255) * brightness) - 0.5) * contrast + 0.5);
  }
  const rr = 0.213 + 0.787 * s;
  const rg = 0.715 - 0.715 * s;
  const rb = 0.072 - 0.072 * s;
  const gr = 0.213 - 0.213 * s;
  const gg = 0.715 + 0.285 * s;
  const gb = 0.072 - 0.072 * s;
  const br = 0.213 - 0.213 * s;
  const bg = 0.715 - 0.715 * s;
  const bb = 0.072 + 0.928 * s;
  for (let i = 0; i < data.length; i += 4) {
    const r = lut[data[i]];
    const g = lut[data[i + 1]];
    const b = lut[data[i + 2]];
    data[i] = Math.round(unit(rr * r + rg * g + rb * b) * 255);
    data[i + 1] = Math.round(unit(gr * r + gg * g + gb * b) * 255);
    data[i + 2] = Math.round(unit(br * r + bg * g + bb * b) * 255);
  }
}
