import {
  ClearOutlined,
  DeleteOutlined,
  RotateRightOutlined,
  SwapOutlined,
  UndoOutlined,
} from '@ant-design/icons';
import { Button, Input, Slider } from 'antd';
import type { KeyboardEvent } from 'react';
import {
  NEUTRAL_ADJUST,
  flipHorizontal,
  isFullCrop,
  isNeutralAdjust,
  rotateClockwise,
  type Adjust,
  type EditState,
  type TextItem,
} from '@/lib/imageEdit';
import { EDIT_ADJUST_RANGE, EDIT_COLORS, EDIT_TEXT_MAX_LENGTH } from '@/lib/imageEditConstants';
import { isImeComposing } from '@/lib/keyboard';
import type { EditTool } from './ImageEditorStage';

type AdjustKey = 'brightness' | 'contrast' | 'saturation';

const ADJUST_SLIDERS: { key: AdjustKey; label: string }[] = [
  { key: 'brightness', label: 'Độ sáng' },
  { key: 'contrast', label: 'Tương phản' },
  { key: 'saturation', label: 'Bão hòa' },
];

const SIZE_LABELS = ['Nhỏ', 'Vừa', 'Lớn'];

/** Controls under the picture for the active tool. Every change goes through `commit` (undoable). */
export function ImageEditorTools({
  tool,
  state,
  sourceSize,
  commit,
  endGroup,
  color,
  onColor,
  sizeIndex,
  onSize,
  erase,
  onErase,
  selectedText,
  draft,
  onDraft,
  onAddText,
  onDoneText,
}: {
  tool: EditTool;
  state: EditState;
  sourceSize: { width: number; height: number };
  commit: (update: (current: EditState) => EditState, group?: string) => void;
  endGroup: () => void;
  color: string;
  onColor: (color: string) => void;
  sizeIndex: number;
  onSize: (index: number) => void;
  erase: boolean;
  onErase: (erase: boolean) => void;
  selectedText: TextItem | null;
  draft: string;
  onDraft: (text: string) => void;
  onAddText: () => void;
  onDoneText: () => void;
}) {
  const palette = (
    <div className="image-editor-colors" role="radiogroup" aria-label="Màu">
      {EDIT_COLORS.map((swatch) => (
        <button
          key={swatch}
          type="button"
          role="radio"
          aria-checked={!erase && color === swatch}
          aria-label={swatch}
          className={`image-editor-color${!erase && color === swatch ? ' on' : ''}`}
          style={{ background: swatch }}
          onClick={() => onColor(swatch)}
        />
      ))}
    </div>
  );

  const sizes = (
    <div className="image-editor-sizes" role="radiogroup" aria-label="Cỡ">
      {SIZE_LABELS.map((label, index) => (
        <button
          key={label}
          type="button"
          role="radio"
          aria-checked={sizeIndex === index}
          aria-label={label}
          title={label}
          className={`image-editor-size${sizeIndex === index ? ' on' : ''}`}
          onClick={() => onSize(index)}
        >
          <span style={{ width: 6 + index * 5, height: 6 + index * 5 }} />
        </button>
      ))}
    </div>
  );

  if (tool === 'crop') {
    const untouched =
      isFullCrop(state.crop, sourceSize.width, sourceSize.height) && state.rotation === 0 && !state.flipX;
    return (
      <div className="image-editor-tools">
        <Button icon={<RotateRightOutlined />} onClick={() => commit(rotateClockwise)}>
          Xoay 90°
        </Button>
        <Button icon={<SwapOutlined />} onClick={() => commit(flipHorizontal)}>
          Lật ngang
        </Button>
        <Button
          icon={<UndoOutlined />}
          disabled={untouched}
          onClick={() =>
            commit((current) => ({
              ...current,
              crop: { x: 0, y: 0, w: sourceSize.width, h: sourceSize.height },
              rotation: 0,
              flipX: false,
            }))
          }
        >
          Đặt lại
        </Button>
        <span className="image-editor-hint">Kéo các góc khung để cắt ảnh.</span>
      </div>
    );
  }

  if (tool === 'draw') {
    return (
      <div className="image-editor-tools">
        {palette}
        {sizes}
        <Button
          icon={<ClearOutlined />}
          type={erase ? 'primary' : 'default'}
          aria-pressed={erase}
          onClick={() => onErase(!erase)}
        >
          Tẩy
        </Button>
        <Button
          icon={<DeleteOutlined />}
          disabled={!state.strokes.length}
          onClick={() => commit((current) => (current.strokes.length ? { ...current, strokes: [] } : current))}
        >
          Xóa nét vẽ
        </Button>
      </div>
    );
  }

  if (tool === 'text') {
    const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key !== 'Enter' || isImeComposing(event)) {
        return;
      }
      event.preventDefault();
      if (selectedText) {
        onDoneText();
      } else {
        onAddText();
      }
    };
    return (
      <div className="image-editor-tools">
        <Input
          className="image-editor-text-input"
          placeholder={selectedText ? 'Sửa chữ' : 'Nhập chữ rồi bấm Thêm'}
          maxLength={EDIT_TEXT_MAX_LENGTH}
          value={selectedText ? selectedText.text : draft}
          onChange={(event) => {
            const text = event.target.value;
            if (selectedText) {
              commit(
                (current) => ({
                  ...current,
                  texts: current.texts.map((item) => (item.id === selectedText.id ? { ...item, text } : item)),
                }),
                `text-${selectedText.id}`,
              );
            } else {
              onDraft(text);
            }
          }}
          onKeyDown={onKeyDown}
        />
        {selectedText ? (
          <>
            <Button onClick={onDoneText}>Xong</Button>
            <Button
              danger
              icon={<DeleteOutlined />}
              onClick={() =>
                commit((current) => ({
                  ...current,
                  texts: current.texts.filter((item) => item.id !== selectedText.id),
                }))
              }
            >
              Xóa chữ
            </Button>
          </>
        ) : (
          <Button type="primary" disabled={!draft.trim()} onClick={onAddText}>
            Thêm
          </Button>
        )}
        {palette}
        {sizes}
        <span className="image-editor-hint">Bấm vào chữ để sửa, kéo để đổi chỗ.</span>
      </div>
    );
  }

  const setAdjust = (patch: Partial<Adjust>, group?: string) =>
    commit((current) => ({ ...current, adjust: { ...current.adjust, ...patch } }), group);

  return (
    <div className="image-editor-tools image-editor-adjust">
      {ADJUST_SLIDERS.map(({ key, label }) => (
        <div key={key} className="image-editor-slider">
          <span>{label}</span>
          <Slider
            min={EDIT_ADJUST_RANGE[key].min}
            max={EDIT_ADJUST_RANGE[key].max}
            value={state.adjust[key]}
            disabled={key === 'saturation' && state.adjust.grayscale}
            tooltip={{ formatter: (value) => `${value ?? 100}%` }}
            onChange={(value) => setAdjust({ [key]: value }, `adjust-${key}`)}
            onChangeComplete={endGroup}
            aria-label={label}
          />
        </div>
      ))}
      <div className="image-editor-adjust-actions">
        <Button
          type={state.adjust.grayscale ? 'primary' : 'default'}
          aria-pressed={state.adjust.grayscale}
          onClick={() => setAdjust({ grayscale: !state.adjust.grayscale })}
        >
          Đen trắng
        </Button>
        <Button
          icon={<UndoOutlined />}
          disabled={isNeutralAdjust(state.adjust)}
          onClick={() => commit((current) => ({ ...current, adjust: NEUTRAL_ADJUST }))}
        >
          Đặt lại màu
        </Button>
      </div>
    </div>
  );
}
