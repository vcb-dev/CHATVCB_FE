import type { ReactNode } from 'react';
import { useUploadProgress } from '../utils/uploadProgress';

const RADIUS = 18;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

type Props = {
  /** Khoá % của ảnh này khi tin đang gửi (imageUploadKey); không có thì là ảnh bình thường */
  progressKey?: string;
  children: ReactNode;
};

/** Khung một ảnh trong tin. Tin đang gửi thì ảnh có trạng thái riêng: chờ lượt (mờ), đang tải (vòng %), xong (rõ) */
export function PhotoCell({ progressKey, children }: Props) {
  const percent = useUploadProgress(progressKey);
  const state = !progressKey
    ? undefined
    : percent === undefined
      ? 'waiting'
      : percent >= 100
        ? 'done'
        : 'uploading';
  return (
    <div className="photo-cell" data-upload={state}>
      {children}
      {state === 'uploading' ? (
        <div className="photo-progress" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
          <svg viewBox="0 0 44 44" width="44" height="44" aria-hidden>
            <circle className="photo-progress-rail" cx="22" cy="22" r={RADIUS} />
            <circle
              className="photo-progress-bar"
              cx="22"
              cy="22"
              r={RADIUS}
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={CIRCUMFERENCE * (1 - (percent ?? 0) / 100)}
              transform="rotate(-90 22 22)"
            />
          </svg>
          <span className="photo-progress-text">{percent}%</span>
        </div>
      ) : null}
    </div>
  );
}
