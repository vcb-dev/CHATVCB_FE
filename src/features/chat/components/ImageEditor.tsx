import {
  BgColorsOutlined,
  DownloadOutlined,
  FontSizeOutlined,
  HighlightOutlined,
  RedoOutlined,
  ScissorOutlined,
  SendOutlined,
  UndoOutlined,
} from '@ant-design/icons';
import { Button, Segmented, Tooltip, message as antMessage } from 'antd';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { initialEditState, type EditState, type TextItem } from '@/lib/imageEdit';
import {
  EDIT_DEFAULT_COLOR,
  EDIT_DEFAULT_SIZE,
  EDIT_PEN_SIZES,
  EDIT_TEXT_SIZES,
} from '@/lib/imageEditConstants';
import { exportEdited, type EditSource } from '@/lib/imageEditRender';
import { saveImageBlob } from '@/lib/saveImage';
import { savedImageFilename } from '@/lib/saveImageName';
import { useEditHistory } from '../hooks/useEditHistory';
import { ImageEditorStage, type EditTool } from './ImageEditorStage';
import { ImageEditorTools } from './ImageEditorTools';

const TOOL_OPTIONS: { value: EditTool; label: string; icon: ReactNode }[] = [
  { value: 'crop', label: 'Cắt & xoay', icon: <ScissorOutlined /> },
  { value: 'draw', label: 'Vẽ', icon: <HighlightOutlined /> },
  { value: 'text', label: 'Chữ', icon: <FontSizeOutlined /> },
  { value: 'adjust', label: 'Màu', icon: <BgColorsOutlined /> },
];

function nearestIndex(values: readonly number[], target: number) {
  let best = 0;
  values.forEach((value, index) => {
    if (Math.abs(value - target) < Math.abs(values[best] - target)) {
      best = index;
    }
  });
  return best;
}

/**
 * Edit one photo: crop / turn / mirror, draw, add text, adjust colours (all undoable), then save it to the
 * device or send it to the open conversation (`onSend` missing = sending is not allowed there).
 */
export function ImageEditor({
  source,
  onDirtyChange,
  onCancel,
  onSend,
}: {
  source: EditSource;
  onDirtyChange: (dirty: boolean) => void;
  onCancel: () => void;
  onSend?: (file: File) => void;
}) {
  const [initial] = useState(() => initialEditState(source.width, source.height));
  const { state, commit, endGroup, undo, redo, canUndo, canRedo } = useEditHistory<EditState>(initial);
  const [tool, setTool] = useState<EditTool>('draw');
  const [color, setColor] = useState<string>(EDIT_DEFAULT_COLOR);
  const [sizeIndex, setSizeIndex] = useState(EDIT_DEFAULT_SIZE);
  const [erase, setErase] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState<'save' | 'send' | null>(null);
  // State last saved to the device (or the untouched photo): closing from here asks nothing
  const [cleanState, setCleanState] = useState<EditState>(initial);
  const textCount = useRef(0);

  const dirty = state !== cleanState;
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  // Undo can remove the selected text
  const selectedText = state.texts.find((item) => item.id === selectedId) ?? null;
  const base = Math.min(state.crop.w, state.crop.h);

  function selectText(id: string | null) {
    const previous = selectedText;
    if (previous && previous.id !== id && !previous.text.trim()) {
      // A text emptied while editing goes away (merged into the same undo step as the editing)
      commit(
        (current) => ({ ...current, texts: current.texts.filter((item) => item.id !== previous.id) }),
        `text-${previous.id}`,
      );
    }
    endGroup();
    setSelectedId(id);
    const next = id ? state.texts.find((item) => item.id === id) : null;
    if (next) {
      setColor(next.color);
      setSizeIndex(nearestIndex(EDIT_TEXT_SIZES, next.size / base));
    }
  }

  function changeTool(next: EditTool) {
    if (next !== 'text') {
      selectText(null);
    }
    endGroup();
    setTool(next);
  }

  function updateSelected(patch: Partial<TextItem>) {
    if (!selectedText) {
      return;
    }
    commit((current) => ({
      ...current,
      texts: current.texts.map((item) => (item.id === selectedText.id ? { ...item, ...patch } : item)),
    }));
  }

  function pickColor(next: string) {
    setColor(next);
    setErase(false);
    if (tool === 'text') {
      updateSelected({ color: next });
    }
  }

  function pickSize(index: number) {
    setSizeIndex(index);
    if (tool === 'text') {
      updateSelected({ size: EDIT_TEXT_SIZES[index] * base });
    }
  }

  function addText() {
    const text = draft.trim();
    if (!text) {
      return;
    }
    textCount.current += 1;
    // Centre of the shown part stays the centre whatever the turn or mirror
    const item: TextItem = {
      id: `t${textCount.current}`,
      text,
      color,
      size: EDIT_TEXT_SIZES[sizeIndex] * base,
      x: state.crop.x + state.crop.w / 2,
      y: state.crop.y + state.crop.h / 2,
    };
    commit((current) => ({ ...current, texts: [...current.texts, item] }));
    setDraft('');
    setSelectedId(item.id);
  }

  async function render(): Promise<Blob | null> {
    try {
      return await exportEdited(source, state);
    } catch {
      antMessage.error('Không xuất được ảnh đã sửa.');
      return null;
    }
  }

  async function save() {
    setBusy('save');
    const blob = await render();
    setBusy(null);
    if (blob) {
      saveImageBlob(blob);
      setCleanState(state);
    }
  }

  async function send() {
    if (!onSend) {
      return;
    }
    setBusy('send');
    const blob = await render();
    setBusy(null);
    if (blob) {
      onSend(new File([blob], savedImageFilename(blob.type, new Date()), { type: blob.type }));
    }
  }

  return (
    <div className="image-editor">
      <Segmented<EditTool>
        className="image-editor-modes"
        block
        options={TOOL_OPTIONS}
        value={tool}
        onChange={changeTool}
      />
      <ImageEditorStage
        source={source}
        state={state}
        tool={tool}
        pen={{ color, width: EDIT_PEN_SIZES[sizeIndex] * base, erase }}
        selectedTextId={selectedText?.id ?? null}
        onSelectText={selectText}
        commit={commit}
        endGroup={endGroup}
      />
      <ImageEditorTools
        tool={tool}
        state={state}
        sourceSize={source}
        commit={commit}
        endGroup={endGroup}
        color={color}
        onColor={pickColor}
        sizeIndex={sizeIndex}
        onSize={pickSize}
        erase={erase}
        onErase={setErase}
        selectedText={selectedText}
        draft={draft}
        onDraft={setDraft}
        onAddText={addText}
        onDoneText={() => selectText(null)}
      />
      <div className="image-editor-footer">
        <div className="image-editor-history">
          <Tooltip title="Hoàn tác">
            <Button type="text" icon={<UndoOutlined />} aria-label="Hoàn tác" disabled={!canUndo} onClick={undo} />
          </Tooltip>
          <Tooltip title="Làm lại">
            <Button type="text" icon={<RedoOutlined />} aria-label="Làm lại" disabled={!canRedo} onClick={redo} />
          </Tooltip>
        </div>
        <div className="image-editor-actions">
          <Button onClick={onCancel}>Hủy</Button>
          <Button icon={<DownloadOutlined />} loading={busy === 'save'} disabled={busy === 'send'} onClick={() => void save()}>
            Lưu về máy
          </Button>
          {onSend ? (
            <Button
              type="primary"
              icon={<SendOutlined />}
              loading={busy === 'send'}
              disabled={busy === 'save'}
              onClick={() => void send()}
            >
              Gửi
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
