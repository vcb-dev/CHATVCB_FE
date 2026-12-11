import { Button, Modal } from 'antd';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/api/client';
import { EmptyState } from '@/components/EmptyState';
import { LoadingState } from '@/components/LoadingState';
import { loadEditSource, releaseEditSource, type EditSource } from '@/lib/imageEditRender';
import { ImageEditor } from './ImageEditor';

/**
 * "Chỉnh sửa" from the chat image viewer. The photo is fetched as a blob (like Tải về), so the canvas can
 * read R2/Cloudinary images without being tainted. Mount it only while editing: unmounting frees the photo.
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
  const [source, setSource] = useState<EditSource | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const dirtyRef = useRef(false);

  useEffect(() => {
    let alive = true;
    let loaded: EditSource | null = null;
    setFailed(false);
    api
      .download(src)
      .then(loadEditSource)
      .then((next) => {
        if (alive) {
          loaded = next;
          setSource(next);
        } else {
          releaseEditSource(next);
        }
      })
      .catch(() => {
        if (alive) {
          setFailed(true);
        }
      });
    return () => {
      alive = false;
      if (loaded) {
        releaseEditSource(loaded);
      }
    };
  }, [src, attempt]);

  const onDirtyChange = useCallback((dirty: boolean) => {
    dirtyRef.current = dirty;
  }, []);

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

  return (
    <Modal
      open
      title="Chỉnh sửa ảnh"
      className="image-editor-modal"
      width={960}
      centered
      mask={{ closable: false }}
      footer={null}
      onCancel={requestClose}
    >
      {source ? (
        <ImageEditor
          source={source}
          onDirtyChange={onDirtyChange}
          onCancel={requestClose}
          onSend={
            onSend
              ? (file) => {
                  onSend(file);
                  onClose();
                }
              : undefined
          }
        />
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
