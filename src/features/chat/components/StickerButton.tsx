import { CloseOutlined, GifOutlined, SmileOutlined } from '@ant-design/icons';
import { Button, Input, Tooltip } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { LOCAL_GIFS } from 'virtual:local-gifs';
import { api, fileSrc } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { EMOJIS } from '../utils/emojis';
import { STICKER_PACK } from '../utils/stickerPack';
import { StickerImage } from './StickerImage';

type Tab = 'emoji' | 'sticker' | 'gif';

type GifItem = { id: string; url: string; preview: string; name?: string; local?: true };

const EMPTY_GIFS: GifItem[] = [];

function normalizeGifQuery(text: string): string {
  return text
    .normalize('NFC')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

const STICKERS = [
  '👍', '👎', '❤️', '😂', '😭', '😡', '😍', '🔥', '🎉', '🙏',
  '👏', '😎', '🤔', '😱', '😴', '💪', '👋', '🤣', '😘', '🤗',
  '🫡', '💯', '✨', '🌹', '🤝', '👌', '🥳', '😤', '😅', '🤩',
];

export function StickerButton({
  disabled,
  onEmoji,
  onSticker,
  onPackSticker,
  onGif,
}: {
  disabled: boolean;
  onEmoji: (emoji: string) => void;
  onSticker: (emoji: string) => void;
  onPackSticker: (id: string) => void;
  onGif: (url: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="sticker-wrap">
      <Tooltip title="Emoji / sticker / GIF">
        <Button
          type="text"
          className="composer-tool"
          icon={<SmileOutlined />}
          aria-label="Emoji / sticker / GIF"
          disabled={disabled}
          onClick={() => setOpen((current) => !current)}
        />
      </Tooltip>
      {open ? (
        <StickerPanel
          onClose={() => setOpen(false)}
          onEmoji={onEmoji}
          onSticker={(emoji) => {
            onSticker(emoji);
            setOpen(false);
          }}
          onPackSticker={(id) => {
            onPackSticker(id);
            setOpen(false);
          }}
          onGif={(url) => {
            onGif(url);
            setOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}

/** Without `onSticker`/`onPackSticker` the Sticker tab is hidden (e.g. Messenger-style notes take only emoji + GIF). */
export function StickerPanel({
  onClose,
  onEmoji,
  onSticker,
  onPackSticker,
  onGif,
  initialTab = 'emoji',
  className,
}: {
  onClose: () => void;
  onEmoji: (emoji: string) => void;
  onSticker?: (emoji: string) => void;
  onPackSticker?: (id: string) => void;
  onGif?: (url: string) => void;
  initialTab?: Tab;
  className?: string;
}) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [query, setQuery] = useState('');
  const gifQuery = useDebouncedValue(query);
  const gifResult = useQuery({
    queryKey: queryKeys.gifs(gifQuery),
    queryFn: () => api.gifs(gifQuery),
    enabled: tab === 'gif',
  });
  const localGifs = useMemo<readonly GifItem[]>(() => {
    const normalized = normalizeGifQuery(query);
    if (!normalized) {
      return LOCAL_GIFS;
    }
    const tokens = normalized.split(/\s+/).filter(Boolean);
    return LOCAL_GIFS.filter((item) => tokens.every((token) => item.search.includes(token)));
  }, [query]);
  const remoteGifs: readonly GifItem[] = gifResult.data ?? EMPTY_GIFS;
  const gifs = useMemo<GifItem[]>(() => [...localGifs, ...remoteGifs], [localGifs, remoteGifs]);
  const gifError = gifResult.isError
    ? 'Không tải được GIF.'
    : gifResult.data && !gifs.length
      ? 'Không có GIF. Bạn vẫn gửi được file GIF từ máy.'
      : '';

  return (
    <div className={className ? `sticker-panel ${className}` : 'sticker-panel'}>
      <div className="sticker-tabs">
        <button type="button" className={tab === 'emoji' ? 'active' : ''} onClick={() => setTab('emoji')}>
          Emoji
        </button>
        {onSticker && onPackSticker ? (
          <button type="button" className={tab === 'sticker' ? 'active' : ''} onClick={() => setTab('sticker')}>
            Sticker
          </button>
        ) : null}
        {onGif ? (
          <button type="button" className={tab === 'gif' ? 'active' : ''} onClick={() => setTab('gif')}>
            <GifOutlined /> GIF
          </button>
        ) : null}
        <button type="button" className="sticker-close" onClick={onClose} aria-label="Đóng">
          <CloseOutlined />
        </button>
      </div>
      {tab === 'emoji' ? (
        <div className="emoji-grid">
          {EMOJIS.map((item) => (
            <button key={item} type="button" onClick={() => onEmoji(item)}>
              {item}
            </button>
          ))}
        </div>
      ) : null}
      {tab === 'sticker' && onSticker && onPackSticker ? (
        <>
          <div className="sticker-pack-grid">
            {STICKER_PACK.map((item) => (
              <button key={item.id} type="button" title={item.text} onClick={() => onPackSticker(item.id)}>
                <StickerImage id={item.id} />
              </button>
            ))}
          </div>
          <div className="sticker-section-title">Emoji lớn</div>
          <div className="sticker-grid">
            {STICKERS.map((item) => (
              <button key={item} type="button" onClick={() => onSticker(item)}>
                {item}
              </button>
            ))}
          </div>
        </>
      ) : null}
      {tab === 'gif' ? (
        <div className="gif-box">
          <Input
            allowClear
            placeholder="Tìm GIF..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {gifs.length ? (
            <div className="gif-grid">
              {gifs.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  title={item.name}
                  onClick={() => onGif?.(item.url)}
                >
                  <img
                    src={item.local ? fileSrc(item.preview) : item.preview}
                    alt={item.name ?? ''}
                    className={item.local ? 'gif-local' : undefined}
                    loading="lazy"
                    decoding="async"
                  />
                </button>
              ))}
            </div>
          ) : (
            <p className="gif-empty">{gifError || 'Đang tải...'}</p>
          )}
        </div>
      ) : null}
    </div>
  );
}
