import { DownloadOutlined, SendOutlined } from '@ant-design/icons';
import { Button, Modal, message as antMessage } from 'antd';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { getCurrentImgDataFunction } from 'react-filerobot-image-editor';
import { api } from '@/api/client';
import { EmptyState } from '@/components/EmptyState';
import { LoadingState } from '@/components/LoadingState';
import { EDIT_JPEG_QUALITY } from '@/lib/imageEditConstants';
import { saveImageBlob } from '@/lib/saveImage';
import { savedImageFilename } from '@/lib/saveImageName';
import type { EditorDesign } from './ImageEditor';

const ImageEditor = lazy(() => import('./ImageEditor').then((m) => ({ default: m.ImageEditor })));

type Photo = { url: string; width: number; height: number; type: 'image/jpeg' | 'image/png' };

/** Parts of the editor state that change the saved picture (not zoom, selection or the active tool). */
function editSignature(design: EditorDesign) {
  const { annotations, finetunes, finetunesProps, filter, adjustments, resize } = design;
  return JSON.stringify({ annotations, finetunes, finetunesProps, filter, adjustments, resize });
}

function isEdited(design: EditorDesign) {
  const adjust = design.adjustments;
  return Boolean(
    Object.keys(design.annotations ?? {}).length ||
      design.finetunes?.length ||
      design.filter ||
      adjust?.rotation ||
      adjust?.isFlippedX ||
      adjust?.isFlippedY ||
      adjust?.crop?.width != null ||
      design.resize?.width ||
      design.resize?.height,
  );
}

/**
 * "Chỉnh sửa" from the chat image viewer: crop / rotate / flip, draw and add text, adjust colours, then send the
 * result to the open conversation (`onSend` missing = not allowed there) or save it. The photo is fetched as a
 * blob (like Tải về), so the canvas can read R2/Cloudinary images. Mount it only while editing.
 */
export function ImageEditorModal({
  src,
  onClose,
  onSend,
}: {
  src: string;
  onClose: () => void;
  onSend?: (file: File) => void;
}) {
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState<'save' | 'send' | null>(null);
  const exportRef = useRef<getCurrentImgDataFunction | undefined>(undefined);
  const dirtyRef = useRef(false);
  const lastSignatureRef = useRef('');
  // Signature at the last "Lưu về máy"; until then any edit counts as unsaved
  const savedSignatureRef = useRef<string | null>(null);

  useEffect(() => {
    let alive = true;
    let url = '';
    setFailed(false);
    api
      .download(src)
      .then(async (blob) => {
        // Decoding also rejects anything that is not an image
        const bitmap = await createImageBitmap(blob);
        const size = { width: bitmap.width, height: bitmap.height };
        bitmap.close();
        if (!alive) {
          return;
        }
        url = URL.createObjectURL(blob);
        // JPEG stays JPEG; PNG/GIF/WebP may be transparent, so they become PNG
        setPhoto({ url, ...size, type: blob.type === 'image/jpeg' ? 'image/jpeg' : 'image/png' });
      })
      .catch(() => {
        if (alive) {
          setFailed(true);
        }
      });
    return () => {
      alive = false;
      if (url) {
        URL.revokeObjectURL(url);
      }
    };
  }, [src, attempt]);

  function onModify(design: EditorDesign) {
    const signature = editSignature(design);
    lastSignatureRef.current = signature;
    dirtyRef.current =
      savedSignatureRef.current === null ? isEdited(design) : signature !== savedSignatureRef.current;
  }

  function requestClose() {
    if (!dirtyRef.current) {
      onClose();
      return;
    }
    Modal.confirm({
      title: 'Bỏ các chỉnh sửa?',
      content: 'Ảnh đã sửa chưa được gửi hay lưu.',
      okText: 'Bỏ',
      cancelText: 'Sửa tiếp',
      okButtonProps: { danger: true },
      onOk: onClose,
    });
  }

  async function render(): Promise<Blob | null> {
    const getData = exportRef.current;
    if (!getData || !photo) {
      return null;
    }
    try {
      const extension = photo.type === 'image/jpeg' ? 'jpeg' : 'png';
      const { imageData } = getData({ name: 'chatvcb', extension, quality: EDIT_JPEG_QUALITY }, 1);
      const canvas = imageData.imageCanvas;
      if (!canvas) {
        throw new Error('No canvas from the editor.');
      }
      return await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error('Could not encode the edited image.'))),
          photo.type,
          EDIT_JPEG_QUALITY,
        ),
      );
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
      savedSignatureRef.current = lastSignatureRef.current;
      dirtyRef.current = false;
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
      onClose();
    }
  }

  const footer = photo
    ? [
        <Button key="cancel" onClick={requestClose}>
          Hủy
        </Button>,
        <Button
          key="save"
          icon={<DownloadOutlined />}
          loading={busy === 'save'}
          disabled={busy === 'send'}
          onClick={() => void save()}
        >
          Lưu về máy
        </Button>,
        onSend ? (
          <Button
            key="send"
            type="primary"
            icon={<SendOutlined />}
            loading={busy === 'send'}
            disabled={busy === 'save'}
            onClick={() => void send()}
          >
            Gửi
          </Button>
        ) : null,
      ]
    : null;

  return (
    <Modal
      open
      title="Chỉnh sửa ảnh"
      className="image-editor-modal"
      width={1100}
      centered
      mask={{ closable: false }}
      footer={footer}
      onCancel={requestClose}
    >
      {photo ? (
        <div className="image-editor-host">
          <Suspense fallback={<LoadingState label="Đang mở trình sửa ảnh..." />}>
            <ImageEditor
              src={photo.url}
              width={photo.width}
              height={photo.height}
              exportRef={exportRef}
              onModify={onModify}
            />
          </Suspense>
        </div>
      ) : failed ? (
        <EmptyState
          title="Không mở được ảnh"
          description="Kiểm tra kết nối rồi thử lại."
          action={<Button onClick={() => setAttempt((value) => value + 1)}>Thử lại</Button>}
        />
      ) : (
        <LoadingState label="Đang mở ảnh..." />
      )}
    </Modal>
  );
}
