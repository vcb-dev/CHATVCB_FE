import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import type { MessageLinkPreview } from '@/types';

/**
 * `preview` is the card data sent with the message. When present the card makes no request
 * (a pending one stays hidden until `message.updated` brings the page); older messages have
 * none and fall back to `GET /link-preview`.
 */
export function LinkPreviewCard({ url, preview }: { url: string; preview?: MessageLinkPreview | null }) {
  const { data: fetched, isLoading, isError } = useQuery({
    queryKey: queryKeys.linkPreview(url),
    queryFn: () => api.linkPreview(url),
    staleTime: Infinity,
    retry: false,
    enabled: !preview,
  });
  const data = preview ?? (isLoading || isError ? undefined : fetched);

  if (!data || !data.title) {
    return null;
  }

  let hostname = '';
  try {
    hostname = new URL(url).hostname;
  } catch {
    hostname = '';
  }

  return (
    <a
      className="link-card"
      href={url}
      target="_blank"
      rel="noreferrer"
      onClick={(e) => e.stopPropagation()}
    >
      {data.imageUrl ? (
        <img className="link-card-img" src={data.imageUrl} alt="" loading="lazy" />
      ) : null}
      <div className="link-card-body">
        <small>{data.siteName || hostname}</small>
        <strong>{data.title}</strong>
        {data.description ? <span>{data.description}</span> : null}
      </div>
    </a>
  );
}
