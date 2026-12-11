import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
} from 'react';
import {
  adjustFilter,
  applyMatrix,
  dragCrop,
  invertMatrix,
  mapRect,
  orientedSize,
  snapCrop,
  viewMatrix,
  type CropHandle,
  type EditState,
  type Point,
  type Rect,
  type Stroke,
} from '@/lib/imageEdit';
import { EDIT_MIN_CROP_PX } from '@/lib/imageEditConstants';
import { drawAnnotations, drawPhoto, textBox, type EditSource } from '@/lib/imageEditRender';

export type EditTool = 'crop' | 'draw' | 'text' | 'adjust';

export type Pen = { color: string; width: number; erase: boolean };

/** Small images are not blown up past this. */
const MAX_UPSCALE = 3;

const CROP_HANDLES: Exclude<CropHandle, 'move'>[] = ['nw', 'ne', 'sw', 'se'];

type TextDrag = { id: string; start: Point; origin: Point; moved: boolean };

type CropDrag = { handle: CropHandle; x: number; y: number; start: Rect };

/**
 * The picture being edited: photo canvas (colour adjustments previewed with CSS `filter`), drawing canvas on
 * top, and the crop frame in crop mode (the whole image is shown so the frame can grow back).
 */
export function ImageEditorStage({
  source,
  state,
  tool,
  pen,
  selectedTextId,
  onSelectText,
  commit,
  endGroup,
}: {
  source: EditSource;
  state: EditState;
  tool: EditTool;
  pen: Pen;
  selectedTextId: string | null;
  onSelectText: (id: string | null) => void;
  commit: (update: (current: EditState) => EditState, group?: string) => void;
  endGroup: () => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const photoRef = useRef<HTMLCanvasElement>(null);
  const layerRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<Stroke | null>(null);
  const pointerRef = useRef<number | null>(null);
  const textDragRef = useRef<TextDrag | null>(null);
  const cropDragRef = useRef<CropDrag | null>(null);
  const frameRef = useRef(0);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const dpr = window.devicePixelRatio || 1;

  useEffect(() => {
    const element = boxRef.current;
    if (!element) {
      return;
    }
    const observer = new ResizeObserver(([entry]) => {
      setBox({ w: entry.contentRect.width, h: entry.contentRect.height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => () => cancelAnimationFrame(frameRef.current), []);

  const region = tool === 'crop' ? { x: 0, y: 0, w: source.width, h: source.height } : state.crop;
  const { x: rx, y: ry, w: rw, h: rh } = region;
  const { rotation, flipX } = state;
  const view = orientedSize(rw, rh, rotation);
  const fit = box.w > 0 && box.h > 0 ? Math.min(box.w / view.w, box.h / view.h, MAX_UPSCALE) : 0;
  const cssW = view.w * fit;
  const cssH = view.h * fit;
  const pxW = Math.max(1, Math.round(cssW * dpr));
  const pxH = Math.max(1, Math.round(cssH * dpr));

  // Source px -> CSS px (pointer input, crop frame) and -> canvas px (drawing)
  const cssMatrix = useMemo(
    () => viewMatrix({ x: rx, y: ry, w: rw, h: rh }, rotation, flipX, fit),
    [rx, ry, rw, rh, rotation, flipX, fit],
  );
  const pixelMatrix = useMemo(
    () => viewMatrix({ x: rx, y: ry, w: rw, h: rh }, rotation, flipX, fit * dpr),
    [rx, ry, rw, rh, rotation, flipX, fit, dpr],
  );

  // Layout effects: resizing a canvas clears it, so repaint before the browser shows the blank frame
  useLayoutEffect(() => {
    const ctx = photoRef.current?.getContext('2d');
    if (ctx && fit > 0) {
      drawPhoto(ctx, source, pixelMatrix);
    }
  }, [source, pixelMatrix, fit, pxW, pxH]);

  const { strokes, texts } = state;
  const shownSelection = tool === 'text' ? selectedTextId : null;
  const paintLayer = useCallback(() => {
    const ctx = layerRef.current?.getContext('2d');
    if (ctx && fit > 0) {
      drawAnnotations(ctx, { strokes, texts }, pixelMatrix, {
        live: liveRef.current,
        selectedId: shownSelection,
        ratio: dpr,
      });
    }
  }, [strokes, texts, pixelMatrix, fit, shownSelection, dpr]);

  useLayoutEffect(() => {
    paintLayer();
  }, [paintLayer, pxW, pxH]);

  const paintRef = useRef(paintLayer);
  paintRef.current = paintLayer;

  function schedulePaint() {
    cancelAnimationFrame(frameRef.current);
    frameRef.current = requestAnimationFrame(() => paintRef.current());
  }

  function cssPoint(event: { clientX: number; clientY: number }): Point {
    const rect = layerRef.current?.getBoundingClientRect();
    return rect ? { x: event.clientX - rect.left, y: event.clientY - rect.top } : { x: 0, y: 0 };
  }

  function toSource(event: { clientX: number; clientY: number }): Point {
    return applyMatrix(invertMatrix(cssMatrix), cssPoint(event));
  }

  function hitText(point: Point) {
    const ctx = layerRef.current?.getContext('2d');
    if (!ctx) {
      return null;
    }
    const pad = 8;
    // Topmost first
    for (let i = texts.length - 1; i >= 0; i -= 1) {
      const area = textBox(ctx, texts[i], cssMatrix);
      if (
        point.x >= area.x - pad &&
        point.x <= area.x + area.w + pad &&
        point.y >= area.y - pad &&
        point.y <= area.y + area.h + pad
      ) {
        return texts[i];
      }
    }
    return null;
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if ((event.pointerType === 'mouse' && event.button !== 0) || pointerRef.current !== null || fit <= 0) {
      return;
    }
    if (tool === 'draw') {
      event.currentTarget.setPointerCapture(event.pointerId);
      pointerRef.current = event.pointerId;
      liveRef.current = { color: pen.color, width: pen.width, erase: pen.erase, points: [toSource(event)] };
      schedulePaint();
    } else if (tool === 'text') {
      const hit = hitText(cssPoint(event));
      onSelectText(hit?.id ?? null);
      if (hit) {
        event.currentTarget.setPointerCapture(event.pointerId);
        pointerRef.current = event.pointerId;
        textDragRef.current = { id: hit.id, start: toSource(event), origin: { x: hit.x, y: hit.y }, moved: false };
      }
    }
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerId !== pointerRef.current) {
      return;
    }
    const live = liveRef.current;
    if (live) {
      // Coalesced events keep fast strokes smooth on high-rate pens and trackpads
      const samples = event.nativeEvent.getCoalescedEvents?.() ?? [];
      const minStep = 1.5 / fit;
      for (const sample of samples.length ? samples : [event]) {
        const point = toSource(sample);
        const last = live.points[live.points.length - 1];
        if (Math.hypot(point.x - last.x, point.y - last.y) >= minStep) {
          live.points.push(point);
        }
      }
      schedulePaint();
      return;
    }
    const drag = textDragRef.current;
    if (drag) {
      const point = toSource(event);
      const x = drag.origin.x + point.x - drag.start.x;
      const y = drag.origin.y + point.y - drag.start.y;
      drag.moved = true;
      commit(
        (current) => ({
          ...current,
          texts: current.texts.map((item) => (item.id === drag.id ? { ...item, x, y } : item)),
        }),
        `move-${drag.id}`,
      );
    }
  }

  function onPointerEnd(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerId !== pointerRef.current) {
      return;
    }
    pointerRef.current = null;
    const live = liveRef.current;
    if (live) {
      liveRef.current = null;
      commit((current) => ({ ...current, strokes: [...current.strokes, live] }));
    }
    if (textDragRef.current) {
      if (textDragRef.current.moved) {
        endGroup();
      }
      textDragRef.current = null;
    }
  }

  const cropFrame = mapRect(cssMatrix, state.crop);

  function onCropDown(event: PointerEvent<HTMLElement>, handle: CropHandle) {
    if (event.pointerType === 'mouse' && event.button !== 0) {
      return;
    }
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    cropDragRef.current = { handle, x: event.clientX, y: event.clientY, start: cropFrame };
  }

  function onCropMove(event: PointerEvent<HTMLDivElement>) {
    const drag = cropDragRef.current;
    if (!drag) {
      return;
    }
    const next = dragCrop(
      drag.start,
      drag.handle,
      event.clientX - drag.x,
      event.clientY - drag.y,
      { w: cssW, h: cssH },
      EDIT_MIN_CROP_PX,
    );
    const crop = snapCrop(mapRect(invertMatrix(cssMatrix), next), source.width, source.height);
    commit((current) => ({ ...current, crop }), 'crop');
  }

  function onCropEnd() {
    if (cropDragRef.current) {
      cropDragRef.current = null;
      endGroup();
    }
  }

  return (
    <div ref={boxRef} className="image-editor-stage">
      <div
        className={`image-editor-canvas tool-${tool}`}
        style={{ width: cssW, height: cssH }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
      >
        <canvas
          ref={photoRef}
          width={pxW}
          height={pxH}
          style={{ width: cssW, height: cssH, filter: adjustFilter(state.adjust) }}
        />
        <canvas ref={layerRef} width={pxW} height={pxH} style={{ width: cssW, height: cssH }} />
        {tool === 'crop' && fit > 0 ? (
          <div
            className="image-editor-crop"
            style={{ left: cropFrame.x, top: cropFrame.y, width: cropFrame.w, height: cropFrame.h }}
            onPointerDown={(event) => onCropDown(event, 'move')}
            onPointerMove={onCropMove}
            onPointerUp={onCropEnd}
            onPointerCancel={onCropEnd}
          >
            {CROP_HANDLES.map((handle) => (
              <span
                key={handle}
                className={`image-editor-handle ${handle}`}
                onPointerDown={(event) => onCropDown(event, handle)}
              />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
