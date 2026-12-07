import { CloudOutlined, PlusOutlined, SearchOutlined } from '@ant-design/icons';
import { Input, Spin, type InputRef } from 'antd';
import { useCallback, useEffect, useMemo, useRef, useState, type UIEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import type { ConversationLabel, LastSeenMap, PageMeta, PresenceUser, Room, User, UserNote } from '@/types';
import type { useRoomPrefs } from '../hooks/useRoomPrefs';
import type { Drafts } from '../utils/drafts';
import { EmptyState } from '@/components/EmptyState';
import { LoadingState } from '@/components/LoadingState';
import { MenuButton } from '@/components/MenuButton';
import { lastSeenShort } from '../utils/presence';
import { countUnreadRooms, filterRooms, isDirectRoom, type RoomFilter } from '../utils/rooms';
import type { NoteViewTarget } from '../utils/userNotes';
import { LabelManagerModal } from './LabelManagerModal';
import { OnlineStrip } from './OnlineStrip';
import { RoomFilterBar } from './RoomFilterBar';
import { RoomListItem } from './RoomListItem';
import { SidebarSearch } from './SidebarSearch';

const FILTER_MIN_ROWS = 10;
const NO_LABELS: ConversationLabel[] = [];
const SEARCH_SHORTCUT = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent)
  ? '⌘K'
  : 'Ctrl K';

export function ChatSidebar(props: {
  user: User;
  rooms: Room[];
  roomId: string;
  roomsMeta: PageMeta;
  loadingOlderRooms: boolean;
  /** Lần tải đầu chưa xong: hiện đang tải thay cho "Không có cuộc trò chuyện nào." */
  loadingRooms?: boolean;
  searchText: string;
  onlineUsers: PresenceUser[];
  isRoomOnline: (room: Room) => boolean;
  lastSeen: LastSeenMap;
  now: number;
  notes: { mine: UserNote | null; byUser: Map<string, UserNote> };
  onOpenNote: (target: NoteViewTarget) => void;
  onSearchTextChange: (value: string) => void;
  onSelectRoom: (room: Room) => void;
  onOpenRoom: (room: Room) => void;
  onOpenMessage: (roomId: string, messageId: string, createdAt?: string) => void;
  onLoadMoreRooms: () => Promise<void>;
  onNewChat: () => void;
  onOpenCloud: () => void;
  prefs: ReturnType<typeof useRoomPrefs>;
  drafts: Drafts;
}) {
  const { user, rooms, roomsMeta, searchText } = props;

  const [filter, setFilter] = useState<RoomFilter>({ kind: 'all' });
  const [managerOpen, setManagerOpen] = useState(false);
  const openManager = useCallback(() => setManagerOpen(true), []);
  const searchInputRef = useRef<InputRef>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const { data: labels = NO_LABELS } = useQuery({
    queryKey: queryKeys.labels,
    queryFn: api.labels,
  });

  useEffect(() => {
    if (filter.kind === 'label') {
      const exists = labels.some((l) => l.id === filter.labelId);
      if (!exists) {
        setFilter({ kind: 'all' });
      }
    }
  }, [labels, filter]);

  const labelMap = useMemo(() => new Map(labels.map((l) => [l.id, l])), [labels]);
  const visibleRooms = useMemo(() => filterRooms(rooms, filter), [rooms, filter]);
  const unreadRoomsCount = useMemo(() => countUnreadRooms(rooms), [rooms]);
  const autoLoadKeyRef = useRef('');

  useEffect(() => {
    if (
      filter.kind === 'all' ||
      searchText.trim() ||
      !roomsMeta.hasMore ||
      !roomsMeta.nextCursor ||
      props.loadingOlderRooms ||
      visibleRooms.length >= FILTER_MIN_ROWS
    ) {
      return;
    }
    // Mỗi trang chỉ tự tải một lần cho mỗi bộ lọc, để tải lỗi không lặp vô hạn
    const key = `${filter.kind === 'label' ? filter.labelId : filter.kind}|${roomsMeta.nextCursor}`;
    if (autoLoadKeyRef.current === key) {
      return;
    }
    autoLoadKeyRef.current = key;
    void props.onLoadMoreRooms();
  }, [filter, roomsMeta.hasMore, roomsMeta.nextCursor, props.loadingOlderRooms, visibleRooms.length, searchText]);

  function handleRoomsScroll(e: UIEvent<HTMLDivElement>) {
    if (searchText.trim() || props.loadingOlderRooms || !roomsMeta.hasMore || !roomsMeta.nextCursor) {
      return;
    }
    const target = e.currentTarget;
    const distanceToBottom = target.scrollHeight - target.scrollTop - target.clientHeight;
    if (distanceToBottom < 80) {
      void props.onLoadMoreRooms();
    }
  }

  return (
    <aside className="sidebar">
      <div className="sidebar-head">
        <div className="sidebar-head-top">
          <MenuButton />
          <h1 className="sidebar-title">Tin nhắn</h1>
          <div className="sidebar-head-actions">
            <button
              type="button"
              className="sidebar-icon-btn"
              title="Cloud của tôi"
              aria-label="Cloud của tôi"
              onClick={props.onOpenCloud}
            >
              <CloudOutlined />
            </button>
            <button
              type="button"
              className="sidebar-new-chat-btn"
              title="Cuộc trò chuyện mới"
              aria-label="Cuộc trò chuyện mới"
              onClick={props.onNewChat}
            >
              <PlusOutlined />
            </button>
          </div>
        </div>
        <div className="sidebar-head-search">
          <Input
            ref={searchInputRef}
            className="sidebar-search-input"
            variant="borderless"
            prefix={<SearchOutlined style={{ color: 'var(--ui-text-time)' }} />}
            suffix={<kbd className="sidebar-search-kbd">{SEARCH_SHORTCUT}</kbd>}
            placeholder="Tìm kiếm"
            allowClear
            value={searchText}
            onChange={(e) => props.onSearchTextChange(e.target.value)}
          />
        </div>
      </div>
      {searchText.trim() ? (
        <SidebarSearch
          query={searchText}
          onClose={() => props.onSearchTextChange('')}
          onOpenRoom={props.onOpenRoom}
          onOpenMessage={props.onOpenMessage}
          rooms={rooms}
        />
      ) : (
        <>
          <OnlineStrip
            user={user}
            onlineUsers={props.onlineUsers}
            rooms={rooms}
            notes={props.notes}
            lastSeen={props.lastSeen}
            now={props.now}
            onOpenRoom={props.onOpenRoom}
            onOpenNote={props.onOpenNote}
          />
          <RoomFilterBar
            filter={filter}
            labels={labels}
            unreadCount={unreadRoomsCount}
            onChange={setFilter}
            onManage={openManager}
          />
          <div className="room-list" onScroll={handleRoomsScroll}>
            {visibleRooms.length === 0 ? (
              props.loadingRooms ? (
                <LoadingState compact size="small" />
              ) : (
                <EmptyState compact title="Không có cuộc trò chuyện nào." />
              )
            ) : (
              visibleRooms.map((item) => {
                const online = props.isRoomOnline(item);
                const lastSeenLabel =
                  isDirectRoom(item) && item.peerUserId
                    ? lastSeenShort(online, props.lastSeen[item.peerUserId], props.now)
                    : '';
                return (
                  <RoomListItem
                    key={item.id}
                    room={item}
                    active={item.id === props.roomId}
                    online={online}
                    lastSeenLabel={lastSeenLabel}
                    onSelect={props.onSelectRoom}
                    actions={props.prefs}
                    label={item.labelId ? labelMap.get(item.labelId) : undefined}
                    labels={labels}
                    draft={props.drafts[item.id]}
                    onManageLabels={openManager}
                  />
                );
              })
            )}
            {props.loadingOlderRooms ? (
              <div className="room-list-loading">
                <Spin size="small" /> <span>Đang tải thêm…</span>
              </div>
            ) : null}
          </div>
        </>
      )}

      <LabelManagerModal
        open={managerOpen}
        onClose={() => setManagerOpen(false)}
      />
    </aside>
  );
}
