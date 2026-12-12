'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Box, ChevronLeft, ChevronRight, Loader2, RefreshCw, Search, X } from 'lucide-react';
import { MAX_OFFSET, PAGE_SIZE, useAdminPipelines } from '@/hooks/useAdminPipelines';
import { AdminPipelineCard, STATUS_LABELS } from '@/components/admin/AdminPipelineCard';
import { PipelineDetailModal } from '@/components/admin/PipelineDetailModal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { PipelineStatus } from '@/types';

export default function AdminPipelinesPage() {
  const t = useTranslations();
  const [query, setQuery] = useState<{ status?: PipelineStatus; userId?: string; offset: number }>({ offset: 0 });
  const [userId, setUserId] = useState('');
  const [selectedId, setSelectedId] = useState<string>();
  const { pipelines, pagination, loading, failed, refresh } = useAdminPipelines(query);
  const selected = pipelines.find((item) => item.id === selectedId);

  return (
    <section aria-label={t('admin.pipelines')} className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex gap-2">
          <select
            aria-label={t('adminPipeline.status')}
            className="h-11 min-w-0 flex-1 rounded-xl border border-input bg-card px-3 text-sm sm:w-52"
            value={query.status ?? ''}
            onChange={(event) => setQuery({ ...query, status: (event.target.value || undefined) as PipelineStatus | undefined, offset: 0 })}
          >
            <option value="">{t('adminPipeline.all')}</option>
            {Object.entries(STATUS_LABELS).map(([status, key]) => (
              <option key={status} value={status}>{t(`adminStatus.${key}`)}</option>
            ))}
          </select>
          <Button type="button" size="icon" variant="outline" onClick={refresh} disabled={loading} aria-label={t('admin.refresh')} className="size-11">
            <RefreshCw className={loading ? 'motion-safe:animate-spin' : undefined} />
          </Button>
        </div>
        <form
          role="search"
          className="flex min-w-0 flex-1 items-center gap-2 sm:ml-auto sm:max-w-md"
          onSubmit={(event) => {
            event.preventDefault();
            setQuery({ ...query, userId: userId.trim(), offset: 0 });
          }}
        >
          <Input
            className="h-11 min-w-0 bg-card"
            placeholder={t('admin.searchByUser')}
            aria-label={t('admin.searchByUser')}
            maxLength={128}
            pattern="[^\/]*"
            value={userId}
            onChange={(event) => setUserId(event.target.value)}
          />
          <Button type="submit" className="h-11"><Search aria-hidden />{t('admin.search')}</Button>
        </form>
      </div>
      {query.userId && (
        <button type="button" className="flex max-w-full items-center gap-2 rounded-full bg-accent px-4 py-2 text-sm text-accent-foreground"
          onClick={() => { setUserId(''); setQuery({ ...query, userId: undefined, offset: 0 }); }}>
          <span className="truncate">{query.userId}</span><X className="size-4 shrink-0" aria-label={t('admin.reset')} />
        </button>
      )}

      {failed && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {t('adminPipeline.listError')}
          <Button variant="outline" size="sm" onClick={refresh} disabled={loading}>{t('common.retry')}</Button>
        </div>
      )}
      <div className="store-card overflow-hidden" aria-busy={loading}>
        <div className="hidden grid-cols-[3.5rem_minmax(0,1fr)_10rem_9rem_8rem_5rem_1rem] gap-4 border-b bg-muted/60 px-6 py-4 text-xs font-medium text-muted-foreground lg:grid">
          <span className="col-span-2">{t('adminPipeline.project')} / {t('admin.table.user')}</span>
          <span>{t('adminPipeline.status')}</span><span>{t('adminPipeline.provider')}</span>
          <span>{t('adminPipeline.created')}</span><span className="text-right">{t('admin.table.credits')}</span>
        </div>
        {loading && !pagination ? (
          <div className="grid place-items-center py-16 text-muted-foreground" role="status">
            <Loader2 className="size-6 motion-safe:animate-spin" /><span className="sr-only">{t('common.loading')}</span>
          </div>
        ) : !failed && !pipelines.length ? (
          <div className="grid place-items-center gap-3 py-16 text-muted-foreground">
            <Box className="size-8" aria-hidden /><p>{t('admin.noPipelines')}</p>
            {(query.status || query.userId) && (
              <Button variant="outline" onClick={() => { setUserId(''); setQuery({ offset: 0 }); }}>{t('admin.reset')}</Button>
            )}
          </div>
        ) : (
          <ul className="divide-y">
            {pipelines.map((pipeline) => (
              <li key={pipeline.id}>
                <AdminPipelineCard pipeline={pipeline} onClick={() => setSelectedId(pipeline.id)} />
              </li>
            ))}
          </ul>
        )}
        {(pagination || query.offset > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 lg:px-6">
            <span role="status" className="text-sm tabular-nums text-muted-foreground">
              {pagination && (pipelines.length ? t('adminPipeline.currentRange', {
                start: query.offset + 1, end: query.offset + pipelines.length, total: pagination.total,
              }) : t('admin.pipelineCount', { count: pagination.total }))}
            </span>
            <div className="flex gap-2">
              <Button size="icon" variant="outline" disabled={loading || query.offset === 0}
                aria-label={t('common.previous')} onClick={() => setQuery({ ...query, offset: query.offset - PAGE_SIZE })}>
                <ChevronLeft />
              </Button>
              <Button size="icon" variant="outline" disabled={loading || !pagination?.hasMore || query.offset >= MAX_OFFSET}
                aria-label={t('common.next')} onClick={() => setQuery({ ...query, offset: query.offset + PAGE_SIZE })}>
                <ChevronRight />
              </Button>
            </div>
            {pagination?.hasMore && query.offset >= MAX_OFFSET && <p className="w-full text-sm text-muted-foreground">{t('adminPipeline.refine')}</p>}
          </div>
        )}
      </div>
      {selected && (
        <PipelineDetailModal key={selected.id} pipeline={selected} onClose={() => setSelectedId(undefined)}
          onPipelineUpdated={refresh} refreshing={loading} refreshFailed={failed} />
      )}
    </section>
  );
}
