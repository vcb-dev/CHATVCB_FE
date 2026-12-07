import type { KeyboardEvent } from 'react';

/**
 * Enter that belongs to an IME (Vietnamese Telex/VNI) still composing a word, not a "send" Enter.
 * Safari reports the committing Enter with isComposing=false but keyCode 229, so both are checked.
 */
export function isImeComposing(event: KeyboardEvent<HTMLElement>): boolean {
  return event.nativeEvent.isComposing || event.keyCode === 229;
}
