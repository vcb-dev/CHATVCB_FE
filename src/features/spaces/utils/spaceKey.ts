const KEY_MAX = 10;

/** Uppercase ASCII words of a Vietnamese name: "Đăng & hiệu quả" → ["DANG", "HIEU", "QUA"]. */
function asciiWords(name: string): string[] {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'D')
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
    .filter(Boolean);
}

/**
 * Suggested space key from its name, like Jira: initials of the words ("Team Tech VCB" → "TTV"),
 * or the first two letters of a single word. Starts with a letter, at most 10 characters.
 */
export function suggestSpaceKey(name: string): string {
  const words = asciiWords(name);
  const initials = words.map((word) => word[0]).join('').replace(/^[0-9]+/, '');
  if (initials.length >= 2) {
    return initials.slice(0, KEY_MAX);
  }
  return words.join('').replace(/^[0-9]+/, '').slice(0, 2);
}
