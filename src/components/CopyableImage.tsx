import { CopyOutlined, DownloadOutlined } from '@ant-design/icons';
import { Image, message as antMessage, type ImageProps } from 'antd';
import { cloneElement, type ReactElement, type ReactNode } from 'react';
import { copyImage } from '@/lib/clipboard';
import { saveImage } from '@/lib/saveImage';
import { EditImageAction } from './EditImageAction';

async function copyWithToast(src: string) {
  try {
    await copyImage(src);
    antMessage.success('Đã sao chép.');
  } catch {
    antMessage.error('Không sao chép được ảnh.');
  }
}

/**
 * Thêm nút Sao chép + Tải về (+ Chỉnh sửa trong màn chat) vào thanh công cụ khi phóng to ảnh. `info.image.url` là ảnh đang xem
 * (ảnh đầy đủ `previewSrc` nếu có, trong album là ảnh hiện tại), nên dùng được cho cả `Image` lẫn `Image.PreviewGroup`
 */
export function imageActionsRender(
  original: ReactElement,
  info: { image: { url: string }; actions: { onClose: () => void } },
) {
  const { className, children } = original.props as { className: string; children: ReactNode };
  const actionCls = `${className.split(' ')[0]}-action`;
  const src = info.image.url;
  return cloneElement(
    original,
    undefined,
    children,
    <button
      key="copy"
      type="button"
      className={`${actionCls} ${actionCls}-copy`}
      aria-label="Sao chép ảnh"
      title="Sao chép ảnh"
      onClick={() => void copyWithToast(src)}
    >
      <CopyOutlined />
    </button>,
    <button
      key="download"
      type="button"
      className={`${actionCls} ${actionCls}-download`}
      aria-label="Tải ảnh về"
      title="Tải ảnh về"
      onClick={() => void saveImage(src)}
    >
      <DownloadOutlined />
    </button>,
    <EditImageAction key="edit" className={`${actionCls} ${actionCls}-edit`} src={src} onClose={info.actions.onClose} />,
  );
}

/** `previewSrc`: ảnh đầy đủ khi phóng to (và để sao chép/tải về), còn `src` có thể là ảnh nhỏ cho lưới */
export function CopyableImage({ previewSrc, ...props }: ImageProps & { src: string; previewSrc?: string }) {
  return <Image {...props} preview={{ src: previewSrc, actionsRender: imageActionsRender }} />;
}
