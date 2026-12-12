'use client';

import { useCallback, useEffect, useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { functions } from '@/lib/firebase';
import type { ListAllPipelinesResponse, PipelineStatus } from '@/types';

export const PAGE_SIZE = 20;
export const MAX_OFFSET = 1000;

interface PipelineQuery {
  status?: PipelineStatus;
  userId?: string;
  offset: number;
}

interface Result {
  query: PipelineQuery;
  revision: number;
  data?: ListAllPipelinesResponse;
  failed: boolean;
}

export function useAdminPipelines(query: PipelineQuery) {
  const [result, setResult] = useState<Result>();
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((n) => n + 1), []);

  useEffect(() => {
    // Ignore late responses after a filter, page or refresh change.
    let current = true;
    async function load() {
      try {
        if (!functions) throw new Error('Firebase not initialized');
        const list = httpsCallable<PipelineQuery & { limit: number }, ListAllPipelinesResponse>(
          functions, 'listAllPipelines'
        );
        const { status, userId, offset } = query;
        const { data } = await list({
          limit: PAGE_SIZE, offset, ...(status && { status }), ...(userId && { userId }),
        });
        if (!data.success) throw new Error('Failed to fetch pipelines');
        if (current) setResult({ query, revision, data, failed: false });
      } catch (error) {
        if (!current) return;
        console.error('Error fetching pipelines', error);
        setResult((previous) => ({
          query, revision, failed: true,
          data: previous?.query === query ? previous.data : undefined,
        }));
      }
    }
    void load();
    return () => { current = false; };
  }, [query, revision]);

  const page = result?.query === query ? result : undefined;
  return {
    pipelines: page?.data?.pipelines ?? [],
    pagination: page?.data?.pagination,
    loading: page?.revision !== revision,
    failed: page?.failed ?? false,
    refresh,
  };
}
