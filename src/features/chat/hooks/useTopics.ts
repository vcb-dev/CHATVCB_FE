import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { message } from 'antd';
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { api } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import { errorText } from '@/lib/errors';
import { TOPIC_GENERAL_KEY, topicKeyOf } from '@/lib/topicConstants';
import type { ChatMessage, Room, RoomTopic, RoomTopicEvent } from '@/types';
import { previewOf } from '../utils/rooms';

const EMPTY_TOPICS: RoomTopic[] = [];

function sortTopics(topics: RoomTopic[]) {
  return topics.sort((a, b) => {
    if (a.id === null) return -1;
    if (b.id === null) return 1;
    return Date.parse(b.lastMessageAt ?? b.createdAt) - Date.parse(a.lastMessageAt ?? a.createdAt);
  });
}

export function applyTopicEvent(queryClient: QueryClient, { roomId, topic }: RoomTopicEvent) {
  const key = queryKeys.topics(roomId);
  queryClient.setQueryData<RoomTopic[]>(key, (old) => old && sortTopics(old.map((item) =>
    item.id === topic.id ? { ...item, ...topic } : item,
  )));
  void queryClient.invalidateQueries({ queryKey: key });
}

export function recordTopicMessage(queryClient: QueryClient, incoming: ChatMessage, viewerId: string, unread: number, mentioned: boolean) {
  const key = queryKeys.topics(incoming.roomId);
  const topicId = incoming.topicId ?? null;
  const topic = queryClient.getQueryData<RoomTopic[]>(key)?.find((item) => item.id === topicId);
  if (!topic) {
    return undefined;
  }
  const preview = previewOf(incoming, viewerId, false);
  queryClient.setQueryData<RoomTopic[]>(key, (old) => old && sortTopics(old.map((item) => {
    if (item.id !== topicId) return item;
    const newer = !item.lastMessageAt || Date.parse(incoming.createdAt) >= Date.parse(item.lastMessageAt);
    return {
      ...item,
      lastMessageAt: newer ? incoming.createdAt : item.lastMessageAt,
      lastMessagePreview: newer ? preview : item.lastMessagePreview,
      unreadCount: item.unreadCount + unread,
      mentioned: item.mentioned || mentioned,
    };
  })));
  return `${topic.title} · ${preview}`;
}

export async function refreshTopicRoom(
  queryClient: QueryClient,
  roomId: string,
  setRooms: Dispatch<SetStateAction<Room[]>>,
  incoming?: { message: ChatMessage; viewerId: string },
) {
  const options = {
    queryKey: queryKeys.topics(roomId),
    queryFn: () => api.topics(roomId),
    staleTime: 0,
  };
  // An in-flight request may have started before the read was saved.
  if (!incoming && queryClient.isFetching({ queryKey: options.queryKey, exact: true })) {
    await queryClient.fetchQuery(options).catch(() => undefined);
  }
  const topics = await queryClient.fetchQuery(options).catch(() => undefined);
  if (!topics && incoming) return;

  const stats = topics && {
    unreadCount: topics.reduce((total, topic) => total + topic.unreadCount, 0),
    mentioned: topics.some((topic) => topic.mentioned),
  };
  const incomingTopic = incoming && topics?.find((topic) => topic.id === (incoming.message.topicId ?? null));
  setRooms((rooms) => rooms.map((room) => {
    if (room.id !== roomId || !room.isForum) return room;
    return {
      ...room,
      ...stats,
      ...(!incoming ? { markedUnread: false } : {}),
      ...(incomingTopic && incoming && room.lastMessageId === incoming.message.id ? {
        lastMessagePreview: `${incomingTopic.title} · ${previewOf(incoming.message, incoming.viewerId, false)}`,
      } : {}),
    };
  }));
}

export function useTopics(room: Room | null) {
  const queryClient = useQueryClient();
  const roomId = room?.id ?? '';
  const isForum = Boolean(room?.isForum);
  const roomRef = useRef(room);
  roomRef.current = room;
  const [selected, setSelected] = useState<{ roomId: string; key: string } | null>(null);
  const topicKey = isForum ? (selected?.roomId === roomId ? selected.key : TOPIC_GENERAL_KEY) : undefined;
  const [editor, setEditor] = useState<{ roomId: string; topic: RoomTopic | null } | null>(null);
  const query = useQuery({
    queryKey: queryKeys.topics(roomId),
    queryFn: () => api.topics(roomId),
    enabled: isForum,
    staleTime: 0,
  });
  const items = query.data ?? EMPTY_TOPICS;

  useEffect(() => {
    if (!isForum && selected?.roomId === roomId) setSelected(null);
  }, [isForum, roomId, selected]);

  const changeTopic = async (topic: RoomTopic, closed: boolean) => {
    if (topic.id === null) return;
    try {
      const updated = await api.updateTopic(roomId, topic.id, { closed });
      applyTopicEvent(queryClient, { roomId, topic: updated });
    } catch (error) {
      message.error(errorText(error, 'Không cập nhật được chủ đề.'));
    }
  };

  const saveTopic = async (title: string, iconEmoji: string, closed?: boolean) => {
    if (!editor || editor.roomId !== roomId) return;
    const topic = editor.topic?.id
      ? await api.updateTopic(roomId, editor.topic.id, { title, iconEmoji, closed })
      : await api.createTopic(roomId, { title, iconEmoji });
    applyTopicEvent(queryClient, { roomId, topic });
    if (editor.topic === null && roomRef.current?.id === roomId && roomRef.current.isForum) {
      setSelected({ roomId, key: topic.id });
    }
    setEditor((current) => current === editor ? null : current);
  };

  return {
    isForum,
    topicKey,
    activeTopic: topicKey ? items.find((item) => topicKeyOf(item.id) === topicKey) : undefined,
    items,
    loading: query.isPending,
    failed: query.isError,
    reload: () => void query.refetch(),
    openTopic: (id: string, key: string) => setSelected({ roomId: id, key }),
    closeTopic: () => setSelected(null),
    editor: isForum && editor?.roomId === roomId ? editor : null,
    editTopic: (topic: RoomTopic | null) => setEditor({ roomId, topic }),
    closeEditor: () => setEditor(null),
    changeTopic,
    saveTopic,
  };
}
