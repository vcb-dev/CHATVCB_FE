/**
 * Max characters in one message. Must match `@MaxLength(4000)` on `content` in the BE
 * (CHATVCB_BE/src/chat/messages/dto/create-message.dto.ts). Longer text is split into several messages by the composer.
 */
export const MESSAGE_CONTENT_MAX = 4000;
