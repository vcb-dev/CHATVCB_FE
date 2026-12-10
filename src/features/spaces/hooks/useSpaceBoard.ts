import { useQuery, useQueryClient } from '@tanstack/react-query';
import { message } from 'antd';
import { useCallback, useMemo } from 'react';
import { api } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import { errorText } from '@/lib/errors';
import type { SpaceIssue, SpaceIssuePatch } from '../types';
import { applyMove, removeIssue, revertIssue, upsertIssue } from '../utils/board';

const EMPTY_ISSUES: SpaceIssue[] = [];

/**
 * Board data of one space (detail + issues) and its mutations.
 * Moves and deletes are optimistic and roll back with a message on error;
 * the server's answer (and the socket echo) then replaces the local copy.
 */
export function useSpaceBoard(spaceId: string | undefined) {
  const queryClient = useQueryClient();
  const enabled = Boolean(spaceId);
  const id = spaceId ?? '';
  const detail = useQuery({ queryKey: queryKeys.space(id), queryFn: () => api.space(id), enabled });
  const issuesQuery = useQuery({ queryKey: queryKeys.spaceIssues(id), queryFn: () => api.spaceIssues(id), enabled });
  const issues = issuesQuery.data ?? EMPTY_ISSUES;

  const setIssues = useCallback(
    (update: (list: SpaceIssue[] | undefined) => SpaceIssue[]) => {
      queryClient.setQueryData<SpaceIssue[]>(queryKeys.spaceIssues(id), update);
    },
    [queryClient, id],
  );

  /**
   * Applies `local` now, runs `remote`; on failure puts back only `issueId` as it was and reports.
   * Changes to other issues that arrived meanwhile (socket) are kept.
   */
  const optimistic = useCallback(
    async <T,>(
      issueId: string,
      local: (list: SpaceIssue[]) => SpaceIssue[],
      remote: () => Promise<T>,
      fallback: string,
    ) => {
      const key = queryKeys.spaceIssues(id);
      await queryClient.cancelQueries({ queryKey: key });
      const before = queryClient.getQueryData<SpaceIssue[]>(key) ?? [];
      setIssues((list) => local(list ?? []));
      try {
        return await remote();
      } catch (err) {
        setIssues((list) => revertIssue(list ?? [], before, issueId));
        message.error(errorText(err, fallback));
        return undefined;
      }
    },
    [queryClient, id, setIssues],
  );

  const moveIssue = useCallback(
    async (issueId: string, columnId: string, prevId: string | null, nextId: string | null) => {
      const moved = await optimistic(
        issueId,
        (list) => applyMove(list, issueId, columnId, prevId, nextId),
        () => api.moveSpaceIssue(id, issueId, { columnId, prevId, nextId }),
        'Không chuyển được việc',
      );
      if (moved) {
        setIssues((list) => upsertIssue(list, moved));
      }
    },
    [id, optimistic, setIssues],
  );

  /** Returns false when the issue could not be created (the message is already shown). */
  const createIssue = useCallback(
    async (columnId: string, title: string) => {
      try {
        const created = await api.createSpaceIssue(id, { title, columnId });
        setIssues((list) => upsertIssue(list, created));
        return true;
      } catch (err) {
        message.error(errorText(err, 'Không tạo được việc'));
        return false;
      }
    },
    [id, setIssues],
  );

  /** Saves one field change; throws so the caller can restore its input. */
  const updateIssue = useCallback(
    async (issueId: string, patch: SpaceIssuePatch) => {
      try {
        const updated = await api.updateSpaceIssue(id, issueId, patch);
        setIssues((list) => upsertIssue(list, updated));
      } catch (err) {
        message.error(errorText(err, 'Không lưu được thay đổi'));
        throw err;
      }
    },
    [id, setIssues],
  );

  const deleteIssue = useCallback(
    async (issueId: string) => {
      await optimistic(
        issueId,
        (list) => removeIssue(list, issueId),
        async () => {
          await api.deleteSpaceIssue(id, issueId);
          return true;
        },
        'Không xoá được việc',
      );
    },
    [id, optimistic],
  );

  /** Column changes reload the space detail (columns are few; no optimistic copy). */
  const runColumnChange = useCallback(
    async (run: () => Promise<unknown>, fallback: string) => {
      try {
        await run();
        await queryClient.invalidateQueries({ queryKey: queryKeys.space(id) });
        return true;
      } catch (err) {
        message.error(errorText(err, fallback));
        return false;
      }
    },
    [queryClient, id],
  );

  const columnActions = useMemo(
    () => ({
      add: (name: string) => runColumnChange(() => api.createSpaceColumn(id, name), 'Không thêm được cột'),
      rename: (columnId: string, name: string) =>
        runColumnChange(() => api.updateSpaceColumn(id, columnId, { name }), 'Không đổi được tên cột'),
      setDone: (columnId: string) =>
        runColumnChange(() => api.updateSpaceColumn(id, columnId, { isDone: true }), 'Không đổi được cột Hoàn thành'),
      reorder: (columnIds: string[]) =>
        runColumnChange(() => api.reorderSpaceColumns(id, columnIds), 'Không sắp xếp được cột'),
      remove: (columnId: string) => runColumnChange(() => api.deleteSpaceColumn(id, columnId), 'Không xoá được cột'),
    }),
    [id, runColumnChange],
  );

  return {
    detail: detail.data,
    issues,
    loading: detail.isPending || issuesQuery.isPending,
    // A failed background refetch keeps the cached board; the error screen is only for a first load
    error: (!detail.data && detail.error) || (!issuesQuery.data && issuesQuery.error) || null,
    refetch: () => {
      void detail.refetch();
      void issuesQuery.refetch();
    },
    createIssue,
    moveIssue,
    updateIssue,
    deleteIssue,
    columnActions,
  };
}

export type SpaceBoardState = ReturnType<typeof useSpaceBoard>;
export type ColumnActions = SpaceBoardState['columnActions'];
