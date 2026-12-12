'use client';

import { useTranslations } from 'next-intl';
import { Box, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PipelineCard } from './PipelineCard';
import type { Pipeline } from '@/types';

interface ProjectGridProps {
  pipelines: Pipeline[];
  loading: boolean;
  error: string | null;
  onClearFilter?: () => void;
}

export function ProjectGrid({ pipelines, loading, error, onClearFilter }: ProjectGridProps) {
  const t = useTranslations();

  if (error) {
    return (
      <div role="alert" className="store-card space-y-4 p-8 text-center">
        <p>{t('history.loadError')}</p>
        <Button variant="outline" onClick={() => window.location.reload()}>
          <RefreshCw /> {t('common.retry')}
        </Button>
      </div>
    );
  }

  if (loading) {
    return (
      <div role="status" className="flex items-center justify-center gap-2 py-12 text-muted-foreground">
        <Loader2 className="size-5 animate-spin" /> {t('common.loading')}
      </div>
    );
  }

  if (!pipelines.length) {
    return (
      <section className="store-card flex flex-col items-center gap-3 px-5 py-12 text-center">
        <Box className="size-9 text-muted-foreground" strokeWidth={1.5} />
        {onClearFilter ? (
          <>
            <p>{t('history.tryAdjustingFilter')}</p>
            <Button variant="outline" onClick={onClearFilter}>{t('dashboard.viewAll')}</Button>
          </>
        ) : (
          <>
            <h2 className="text-xl font-semibold">{t('history.noGenerations')}</h2>
            <p className="text-sm text-muted-foreground">{t('history.uploadToCreate')}</p>
          </>
        )}
      </section>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {pipelines.map((pipeline) => <PipelineCard key={pipeline.id} pipeline={pipeline} />)}
    </div>
  );
}
