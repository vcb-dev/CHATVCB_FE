import type { RefObject } from 'react';
import FilerobotImageEditor, {
  TABS,
  TOOLS,
  type FilerobotImageEditorConfig,
  type getCurrentImgDataFunction,
} from 'react-filerobot-image-editor';
import { updateTranslations } from 'react-filerobot-image-editor/lib/utils/translator';
import {
  EDIT_DEFAULT_COLOR,
  EDIT_FONT,
  EDIT_FONTS,
  EDIT_PEN_RATIO,
  EDIT_TEXT_RATIO,
  EDIT_THEME,
  EDIT_TRANSLATIONS,
} from '@/lib/imageEditConstants';

export type EditorDesign = Parameters<NonNullable<FilerobotImageEditorConfig['onModify']>>[0];

// The library applies `translations` only after its first render: set them up front so the tools shown first
// are in Vietnamese too
updateTranslations(EDIT_TRANSLATIONS);

/**
 * The editor itself (react-filerobot-image-editor), loaded lazily by ImageEditorModal so the library stays out
 * of the main bundle. Its own Save button is removed: the modal reads the picture through `exportRef`.
 */
export function ImageEditor({
  src,
  width,
  height,
  exportRef,
  onModify,
}: {
  src: string;
  width: number;
  height: number;
  exportRef: RefObject<getCurrentImgDataFunction | undefined>;
  onModify: (design: EditorDesign) => void;
}) {
  const shorter = Math.min(width, height);
  const penWidth = Math.max(2, Math.round(shorter * EDIT_PEN_RATIO));
  const fontSize = Math.max(14, Math.round(shorter * EDIT_TEXT_RATIO));
  return (
    <FilerobotImageEditor
      source={src}
      tabsIds={[TABS.ADJUST, TABS.ANNOTATE, TABS.FINETUNE]}
      defaultTabId={TABS.ANNOTATE}
      defaultToolId={TOOLS.PEN}
      // Default is true: it would fetch labels from the vendor's server
      useBackendTranslations={false}
      translations={EDIT_TRANSLATIONS}
      theme={EDIT_THEME}
      // Export at the photo's own size (the library default renders 4x)
      savingPixelRatio={1}
      previewPixelRatio={window.devicePixelRatio || 1}
      removeSaveButton
      getCurrentImgDataFnRef={exportRef}
      onModify={onModify}
      annotationsCommon={{ fill: EDIT_DEFAULT_COLOR, stroke: EDIT_DEFAULT_COLOR }}
      Pen={{ stroke: EDIT_DEFAULT_COLOR, strokeWidth: penWidth }}
      Line={{ stroke: EDIT_DEFAULT_COLOR, strokeWidth: penWidth }}
      Arrow={{ stroke: EDIT_DEFAULT_COLOR, fill: EDIT_DEFAULT_COLOR, strokeWidth: penWidth }}
      Text={{
        text: 'Nhập chữ',
        fill: EDIT_DEFAULT_COLOR,
        strokeWidth: 0,
        fontSize,
        fontFamily: EDIT_FONT,
        fonts: EDIT_FONTS,
      }}
      Rotate={{ angle: 90, componentType: 'buttons' }}
    />
  );
}
