/** Gửi tin: khi nào tự gửi lại, câu lỗi nào cho người dùng, chia tin quá dài. Không import runtime để chạy kiểm được bằng node. */

/** POST tin (JSON nhỏ) quá ngần này coi như kết nối treo. Bước tải ảnh/tệp lên không đặt hạn. */
export const SEND_TIMEOUT_MS = 20_000;

/** Số lần tự gửi lại khi rớt kết nối. Mất mạng thì TanStack dừng giữa các lần, có mạng lại mới gửi tiếp. */
const SEND_RETRIES = 3;

const isTimeout = (error: unknown) =>
  error instanceof DOMException && (error.name === 'TimeoutError' || error.name === 'AbortError');

/** fetch ném TypeError khi không nối được máy chủ (mất mạng, server tắt). */
const isConnectionError = (error: unknown) => error instanceof TypeError;

/** Gửi lại an toàn vì BE trả tin cũ khi trùng clientId; lỗi từ server hay quá hạn thì để người dùng quyết. */
export function shouldRetrySend(failureCount: number, error: unknown): boolean {
  return failureCount < SEND_RETRIES && isConnectionError(error);
}

export function sendErrorText(error: unknown): string {
  if (isTimeout(error)) {
    return 'Mạng chậm, chưa gửi được.';
  }
  if (isConnectionError(error)) {
    return 'Không kết nối được máy chủ.';
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return 'Gửi tin thất bại.';
}

/** Code block fences follow parseRichText (format.ts): a line starting with ``` opens, a line that is exactly ``` closes. */
const CODE_FENCE = '```';
const CLOSING_FENCE_LINE = /^[^\S\n]*```[^\S\n]*(?:\n|$)/;

function endsInsideCode(text: string): boolean {
  let inside = false;
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (inside ? trimmed === CODE_FENCE : trimmed.startsWith(CODE_FENCE)) {
      inside = !inside;
    }
  }
  return inside;
}

const isHighSurrogate = (code: number) => code >= 0xd800 && code <= 0xdbff;

/** Where to cut within the first `limit` chars: blank line, then line break, then space (second half only), else a hard cut. */
function cutPoint(text: string, limit: number): { end: number; next: number } {
  const half = Math.floor(limit / 2);
  for (const separator of ['\n\n', '\n', ' ']) {
    const at = text.lastIndexOf(separator, limit);
    if (at >= half) {
      return { end: at, next: at + separator.length };
    }
  }
  // Never split an emoji's surrogate pair
  const end = isHighSurrogate(text.charCodeAt(limit - 1)) ? limit - 1 : limit;
  return { end, next: end };
}

/**
 * Splits text longer than `max` into several messages of at most `max` UTF-16 units each
 * (the BE counts Unicode characters, so every part passes). A code block cut in two is closed
 * at the end of one part and reopened at the start of the next, so both still render as code.
 * Blank text gives an empty array.
 */
export function splitLongMessage(text: string, max: number): string[] {
  const parts: string[] = [];
  let rest = text;
  while (rest.length > max) {
    // Leave room for the "\n```" that may close a code block
    const { end, next } = cutPoint(rest, max - CODE_FENCE.length - 1);
    const head = rest.slice(0, end).trimEnd();
    const tail = rest.slice(next).replace(/^\n+/, '');
    if (endsInsideCode(head)) {
      parts.push(`${head}\n${CODE_FENCE}`);
      // Block closes right at the cut: drop that fence instead of reopening an empty block
      rest = CLOSING_FENCE_LINE.test(tail) ? tail.replace(CLOSING_FENCE_LINE, '') : `${CODE_FENCE}\n${tail}`;
    } else {
      parts.push(head);
      rest = tail;
    }
  }
  parts.push(rest);
  return parts.filter((part) => part.trim());
}
