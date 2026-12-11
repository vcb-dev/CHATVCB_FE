/**
 * Canvas side of the image editor: decode the photo, draw the photo layer and the drawing layer
 * (strokes + texts), and export the result. Geometry comes from `imageEdit.ts`.
 */
import {
  applyAdjust,
  applyMatrix,
  isNeutralAdjust,
  orientedSize,
  viewMatrix,
  type EditState,
  type Matrix,
  type Rect,
  type Stroke,
  type TextItem,
} from './imageEdit';
import { EDIT_FONT_FAMILY, EDIT_JPEG_QUALITY, EDIT_MAX_EDGE } from './imageEditConstants';

export type EditSource = {
  image: ImageBitmap | HTMLCanvasElement;
  width: number;
  height: number;
  /** Export type: JPEG stays JPEG, anything else (PNG/GIF/WebP may be transparent) becomes PNG. */
  type: 'image/jpeg' | 'image/png';
};

type Ctx = CanvasRenderingContext2D;

function makeCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function context(canvas: HTMLCanvasElement): Ctx {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D is not available.');
  }
  return ctx;
}

/** Decode a downloaded image (only the first frame of a GIF); very large ones are scaled down. */
export async function loadEditSource(blob: Blob): Promise<EditSource> {
  const bitmap = await createImageBitmap(blob);
  const type = blob.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
  const scale = Math.min(1, EDIT_MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  if (scale === 1) {
    return { image: bitmap, width: bitmap.width, height: bitmap.height, type };
  }
  const canvas = makeCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
  const ctx = context(canvas);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return { image: canvas, width: canvas.width, height: canvas.height, type };
}

export function releaseEditSource(source: EditSource) {
  if (source.image instanceof ImageBitmap) {
    source.image.close();
  }
}

function setMatrix(ctx: Ctx, m: Matrix) {
  ctx.setTransform(m.a, m.b, m.c, m.d, m.e, m.f);
}

function clear(ctx: Ctx) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
}

/** Photo only, through matrix `m` (source px -> canvas px). */
export function drawPhoto(ctx: Ctx, source: EditSource, m: Matrix) {
  clear(ctx);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  setMatrix(ctx, m);
  ctx.drawImage(source.image, 0, 0);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

function drawStroke(ctx: Ctx, stroke: Stroke) {
  const [first, ...rest] = stroke.points;
  if (!first) {
    return;
  }
  ctx.globalCompositeOperation = stroke.erase ? 'destination-out' : 'source-over';
  ctx.strokeStyle = stroke.color;
  ctx.fillStyle = stroke.color;
  ctx.lineWidth = stroke.width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  if (!rest.length) {
    // A tap leaves a dot
    ctx.arc(first.x, first.y, stroke.width / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.moveTo(first.x, first.y);
  // Curve through the midpoints so fast strokes do not look jagged
  for (let i = 0; i < rest.length - 1; i += 1) {
    const p = rest[i];
    const q = rest[i + 1];
    ctx.quadraticCurveTo(p.x, p.y, (p.x + q.x) / 2, (p.y + q.y) / 2);
  }
  const last = rest[rest.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
}

function fontOf(px: number) {
  return `700 ${px}px ${EDIT_FONT_FAMILY}`;
}

/** View px per source px of a matrix built by `viewMatrix` (turns and mirrors keep lengths). */
function scaleOf(m: Matrix) {
  return Math.hypot(m.a, m.b);
}

/** Light text gets a dark outline, everything else a white one, so it reads on any photo. */
function outlineFor(color: string) {
  const hex = color.replace('#', '');
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? 'rgba(0, 0, 0, 0.85)' : 'rgba(255, 255, 255, 0.9)';
}

/** Box of a text on the canvas of `ctx` (canvas px), for hit testing and the selection frame. */
export function textBox(ctx: Ctx, item: TextItem, m: Matrix): Rect {
  const px = item.size * scaleOf(m);
  ctx.font = fontOf(px);
  const width = ctx.measureText(item.text).width;
  const height = px * 1.3;
  const centre = applyMatrix(m, item);
  return { x: centre.x - width / 2, y: centre.y - height / 2, w: width, h: height };
}

function drawText(ctx: Ctx, item: TextItem, m: Matrix) {
  const px = item.size * scaleOf(m);
  const centre = applyMatrix(m, item);
  ctx.globalCompositeOperation = 'source-over';
  ctx.font = fontOf(px);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(2, px * 0.14);
  ctx.strokeStyle = outlineFor(item.color);
  ctx.strokeText(item.text, centre.x, centre.y);
  ctx.fillStyle = item.color;
  ctx.fillText(item.text, centre.x, centre.y);
}

function drawSelection(ctx: Ctx, box: Rect, ratio: number) {
  const pad = 6 * ratio;
  ctx.globalCompositeOperation = 'source-over';
  ctx.lineWidth = 1.5 * ratio;
  ctx.setLineDash([6 * ratio, 4 * ratio]);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
  ctx.strokeRect(box.x - pad, box.y - pad, box.w + pad * 2, box.h + pad * 2);
  ctx.lineDashOffset = 5 * ratio;
  ctx.strokeStyle = '#ffffff';
  ctx.strokeRect(box.x - pad, box.y - pad, box.w + pad * 2, box.h + pad * 2);
  ctx.setLineDash([]);
  ctx.lineDashOffset = 0;
}

/**
 * Drawing layer: strokes (the eraser only clears earlier strokes of this layer), then texts on top.
 * `live` is the stroke being drawn right now; `selectedId` gets a dashed frame (screen only).
 */
export function drawAnnotations(
  ctx: Ctx,
  state: Pick<EditState, 'strokes' | 'texts'>,
  m: Matrix,
  options: { live?: Stroke | null; selectedId?: string | null; ratio?: number } = {},
) {
  clear(ctx);
  setMatrix(ctx, m);
  for (const stroke of state.strokes) {
    drawStroke(ctx, stroke);
  }
  if (options.live) {
    drawStroke(ctx, options.live);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (const item of state.texts) {
    drawText(ctx, item, m);
    if (item.id === options.selectedId) {
      drawSelection(ctx, textBox(ctx, item, m), options.ratio ?? 1);
    }
  }
  ctx.globalCompositeOperation = 'source-over';
}

function toBlob(canvas: HTMLCanvasElement, type: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Could not encode the edited image.'))),
      type,
      EDIT_JPEG_QUALITY,
    );
  });
}

/** Full-size result: crop, turn, mirror, colour adjustments, then the drawing layer. */
export async function exportEdited(source: EditSource, state: EditState): Promise<Blob> {
  const { w, h } = orientedSize(state.crop.w, state.crop.h, state.rotation);
  const m = viewMatrix(state.crop, state.rotation, state.flipX, 1);
  const canvas = makeCanvas(w, h);
  const ctx = context(canvas);
  drawPhoto(ctx, source, m);
  if (!isNeutralAdjust(state.adjust)) {
    const pixels = ctx.getImageData(0, 0, w, h);
    applyAdjust(pixels.data, state.adjust);
    ctx.putImageData(pixels, 0, 0);
  }
  if (state.strokes.length || state.texts.length) {
    const layer = makeCanvas(w, h);
    drawAnnotations(context(layer), state, m);
    ctx.drawImage(layer, 0, 0);
  }
  return toBlob(canvas, source.type);
}
