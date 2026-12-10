export const TOPIC_GENERAL_KEY = 'general';
export const TOPIC_GENERAL_TITLE = 'Chung';
export const TOPIC_TITLE_MAX = 128;
export const TOPIC_ICON_MAX = 16;
export const TOPIC_PARAM = 'topic';

export function topicKeyOf(topicId?: string | null): string {
  return topicId ?? TOPIC_GENERAL_KEY;
}

export function threadKeyOf(roomId: string, topicKey?: string): string {
  return topicKey ? `${roomId}:${topicKey}` : roomId;
}
