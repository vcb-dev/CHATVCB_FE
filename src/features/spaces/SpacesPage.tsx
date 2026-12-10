import { PlusOutlined, ProjectOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { Button, message } from 'antd';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import { EmptyState } from '@/components/EmptyState';
import { LoadingState } from '@/components/LoadingState';
import { ModuleLayout } from '@/components/ModuleLayout';
import { ModuleSidebar, type ModuleSidebarGroup } from '@/components/ModuleSidebar';
import { PageHeader } from '@/components/PageHeader';
import { errorText } from '@/lib/errors';
import { SPACE_KIND_LABEL, SPACE_KIND_ORDER } from '@/lib/spacesConstants';
import type { User } from '@/types';
import { BoardToolbar } from './components/BoardToolbar';
import { CreateSpaceModal } from './components/CreateSpaceModal';
import { IssueDetailModal } from './components/IssueDetailModal';
import { SpaceAvatar } from './components/SpaceAvatar';
import { SpaceBoard } from './components/SpaceBoard';
import { SpaceSettings } from './components/SpaceSettings';
import { useSpaceBoard } from './hooks/useSpaceBoard';
import type { SpaceSummary, SpaceTarget } from './types';
import { EMPTY_FILTER, type BoardFilter } from './utils/board';

type SpaceTab = 'board' | 'settings';

const EMPTY_SPACES: SpaceSummary[] = [];
const TABS = [
  { key: 'board', label: 'Bảng' },
  { key: 'settings', label: 'Cài đặt' },
];

export function SpacesPage(props: {
  user: User;
  target: SpaceTarget | null;
  onTargetHandled: () => void;
}) {
  const { target, onTargetHandled } = props;
  const [creating, setCreating] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(target?.spaceId ?? null);
  const [tab, setTab] = useState<SpaceTab>('board');
  const [filter, setFilter] = useState<BoardFilter>(EMPTY_FILTER);
  const [openIssueId, setOpenIssueId] = useState<string | null>(target?.issueId ?? null);
  const list = useQuery({ queryKey: queryKeys.spaces, queryFn: () => api.spaces() });
  const spaces = list.data ?? EMPTY_SPACES;

  // Opened from a toast, a push notification or ?space=&issue=
  useEffect(() => {
    if (!target) {
      return;
    }
    setSelectedId(target.spaceId);
    setTab('board');
    setOpenIssueId(target.issueId ?? null);
    onTargetHandled();
  }, [target, onTargetHandled]);

  const current = spaces.find((space) => space.id === selectedId) ?? spaces[0];
  const currentId = current?.id;
  // The space on screen vanished (deleted, or we were removed; the socket listener already said so).
  // Reset while rendering so its open issue is dropped before the "issue gone" effect sees it.
  const [shownSpaceId, setShownSpaceId] = useState(currentId);
  if (shownSpaceId !== currentId) {
    setShownSpaceId(currentId);
    if (shownSpaceId && !spaces.some((space) => space.id === shownSpaceId)) {
      setSelectedId(null);
      setTab('board');
      setOpenIssueId(null);
    }
  }
  const board = useSpaceBoard(currentId);

  // Each space starts with a clear filter
  useEffect(() => {
    setFilter(EMPTY_FILTER);
  }, [currentId]);

  const openIssue = openIssueId ? board.issues.find((issue) => issue.id === openIssueId) : undefined;
  const seenIssueId = useRef<string | null>(null);
  if (openIssue) {
    seenIssueId.current = openIssue.id;
  }
  // The open issue is gone (deleted by someone else) or the link points to nothing
  const boardReady = !board.loading && Boolean(board.detail);
  useEffect(() => {
    if (!openIssueId || !boardReady || board.issues.some((issue) => issue.id === openIssueId)) {
      return;
    }
    void message.info(seenIssueId.current === openIssueId ? 'Việc này đã bị xoá' : 'Không tìm thấy việc');
    setOpenIssueId(null);
  }, [openIssueId, boardReady, board.issues]);

  const groups = useMemo<ModuleSidebarGroup[]>(
    () =>
      SPACE_KIND_ORDER.map((kind) => ({
        title: SPACE_KIND_LABEL[kind],
        items: spaces
          .filter((space) => space.kind === kind)
          .map((space) => ({
            key: space.id,
            label: space.name,
            icon: <SpaceAvatar spaceKey={space.key} name={space.name} />,
          })),
      })).filter((group) => group.items.length > 0),
    [spaces],
  );

  // After leaving or deleting: back to the board of whatever space comes first
  const leaveCurrent = () => {
    setSelectedId(null);
    setTab('board');
    setOpenIssueId(null);
  };

  const createButton = (
    <Button type="primary" icon={<PlusOutlined />} block onClick={() => setCreating(true)}>
      Tạo không gian
    </Button>
  );

  const modal = (
    <CreateSpaceModal
      open={creating}
      onClose={() => setCreating(false)}
      onCreated={(space) => {
        setSelectedId(space.id);
        setTab('board');
      }}
    />
  );

  if (list.isPending) {
    return (
      <ModuleLayout header={<PageHeader title="Không gian" />}>
        <LoadingState label="Đang tải không gian…" />
      </ModuleLayout>
    );
  }

  if (list.isError && !list.data) {
    return (
      <ModuleLayout header={<PageHeader title="Không gian" />}>
        <EmptyState
          title="Không tải được danh sách không gian"
          description={errorText(list.error, 'Có lỗi xảy ra, hãy thử lại.')}
          action={<Button onClick={() => void list.refetch()}>Thử lại</Button>}
        />
      </ModuleLayout>
    );
  }

  if (!current) {
    return (
      <ModuleLayout header={<PageHeader title="Không gian" />}>
        <EmptyState
          icon={<ProjectOutlined />}
          title="Bạn chưa ở không gian nào"
          description="Tạo một không gian cho team hoặc dự án, thêm mọi người vào rồi giao việc trên bảng."
          action={
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>
              Tạo không gian
            </Button>
          }
        />
        {modal}
      </ModuleLayout>
    );
  }

  return (
    <ModuleLayout
      flush
      sidebar={
        <ModuleSidebar
          title="Không gian"
          action={createButton}
          groups={groups}
          activeKey={current.id}
          onSelect={(key) => {
            setSelectedId(key);
            setTab('board');
          }}
        />
      }
      header={
        <PageHeader
          icon={<SpaceAvatar spaceKey={current.key} name={current.name} size={28} />}
          title={current.name}
          meta={`${SPACE_KIND_LABEL[current.kind]} · ${current.memberCount} thành viên`}
          tabs={{ items: TABS, activeKey: tab, onChange: (key) => setTab(key as SpaceTab) }}
        >
          {tab === 'board' && board.detail ? (
            <BoardToolbar members={board.detail.members} filter={filter} onChange={setFilter} />
          ) : null}
        </PageHeader>
      }
    >
      <div className="space-body">
        {board.error ? (
          <EmptyState
            title="Không tải được bảng"
            description={errorText(board.error, 'Có lỗi xảy ra, hãy thử lại.')}
            action={<Button onClick={board.refetch}>Thử lại</Button>}
          />
        ) : board.loading || !board.detail ? (
          <LoadingState label="Đang tải bảng…" />
        ) : tab === 'board' ? (
          <SpaceBoard
            detail={board.detail}
            issues={board.issues}
            filter={filter}
            userId={props.user.id}
            onOpenIssue={setOpenIssueId}
            onMove={board.moveIssue}
            onCreate={board.createIssue}
            columnActions={board.columnActions}
          />
        ) : (
          <SpaceSettings
            detail={board.detail}
            issues={board.issues}
            userId={props.user.id}
            columnActions={board.columnActions}
            onLeft={leaveCurrent}
            onDeleted={leaveCurrent}
          />
        )}
      </div>
      {openIssue && board.detail && (
        <IssueDetailModal
          key={openIssue.id}
          issue={openIssue}
          detail={board.detail}
          userId={props.user.id}
          onClose={() => setOpenIssueId(null)}
          onUpdate={(patch) => board.updateIssue(openIssue.id, patch)}
          onDelete={async () => {
            // Close first so the "deleted" notice is not shown for our own delete
            setOpenIssueId(null);
            await board.deleteIssue(openIssue.id);
          }}
        />
      )}
      {modal}
    </ModuleLayout>
  );
}
