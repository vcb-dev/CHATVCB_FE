import { useState } from 'react';
import { ownImageSrc, photoThumbSrc } from '../utils/messageStore';

/** Ảnh nhỏ trong dải "Ảnh/Video" của phòng. Ảnh R2 cũ chưa có ảnh nhỏ (404) thì tự quay về ảnh đầy đủ, chỉ một lần */
export function PhotoThumb({ url, alt = '' }: { url: string; alt?: string }) {
  const [full, setFull] = useState(false);
  return (
    <img
      src={full ? ownImageSrc(url) : photoThumbSrc(url)}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setFull(true)}
    />
  );
}
