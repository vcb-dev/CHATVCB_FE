import type { MouseEvent } from 'react';
import { Image } from 'antd';
import { imageActionsRender } from '@/components/CopyableImage';
import { ownImageSrc } from '../utils/messageStore';
import { imageUploadKey } from '../utils/uploadProgress';
import { PhotoCell } from './PhotoCell';

type Props = {
  images: { id: string; url: string }[];
  onOpen: () => void;
  /** clientId của tin đang gửi: mỗi ô hiện % tải lên của riêng ảnh đó */
  uploadKey?: string;
};

export function ImageAlbum({ images, onOpen, uploadKey }: Props) {
  const cols = images.length === 2 || images.length === 4 ? 2 : 3;

  return (
    <div className={`image-album cols-${cols}`}>
      <Image.PreviewGroup preview={{ actionsRender: imageActionsRender }}>
        {images.map((img, index) => (
          <PhotoCell key={img.id} progressKey={uploadKey ? imageUploadKey(uploadKey, index) : undefined}>
            <Image
              src={ownImageSrc(img.url)}
              alt=""
              className="album-photo"
              onClick={(event: MouseEvent) => {
                event.stopPropagation();
                onOpen();
              }}
            />
          </PhotoCell>
        ))}
      </Image.PreviewGroup>
    </div>
  );
}
