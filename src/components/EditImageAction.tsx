import { EditOutlined } from '@ant-design/icons';
import { useImageEdit } from '@/lib/imageEditContext';

/**
 * "Chỉnh sửa" button in the image viewer toolbar. Closes the viewer first, so its arrow / Esc keys do not
 * fight the editor. Hidden where no editor is provided.
 */
export function EditImageAction({ className, src, onClose }: { className: string; src: string; onClose: () => void }) {
  const edit = useImageEdit();
  if (!edit) {
    return null;
  }
  return (
    <button
      type="button"
      className={className}
      aria-label="Chỉnh sửa ảnh"
      title="Chỉnh sửa ảnh"
      onClick={() => {
        onClose();
        edit.open(src);
      }}
    >
      <EditOutlined />
    </button>
  );
}
