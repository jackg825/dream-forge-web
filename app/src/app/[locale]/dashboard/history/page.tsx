'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Plus } from 'lucide-react';
import { AuthGuard } from '@/components/auth/AuthGuard';
import { UserHeader } from '@/components/layout/headers';
import { ProjectGrid } from '@/components/history/ProjectGrid';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { usePipelines } from '@/hooks/usePipelines';
import { Link } from '@/i18n/navigation';
import { projectStages, type ProjectFilter } from '@/lib/project-history';

const FILTERS: ProjectFilter[] = ['all', 'pending', 'processing', 'completed', 'failed'];
const ITEMS_PER_PAGE = 12;

function HistoryContent() {
  const t = useTranslations();
  const { user, loading: authLoading } = useAuth();
  const { pipelines, loading, error } = usePipelines(user?.uid);
  const [filter, setFilter] = useState<ProjectFilter>('all');
  const [visibleCount, setVisibleCount] = useState(ITEMS_PER_PAGE);

  const counts = { all: pipelines.length, pending: 0, processing: 0, completed: 0, failed: 0 };
  for (const pipeline of pipelines) counts[projectStages[pipeline.status].filter]++;
  const filtered = pipelines.filter((p) => filter === 'all' || projectStages[p.status].filter === filter);

  function changeFilter(next: ProjectFilter) {
    setFilter(next);
    setVisibleCount(ITEMS_PER_PAGE);
  }

  return (
    <div className="min-h-screen bg-background">
      <UserHeader />
      <main className="studio-shell">
        <div className="mb-7 flex flex-wrap items-center justify-between gap-5">
          <div>
            <h1 className="studio-page-title">{t('history.title')}</h1>
            <p className="studio-page-subtitle">{t('history.subtitle')}</p>
          </div>
          <Button asChild size="lg">
            <Link href="/generate"><Plus /> {t('history.newGeneration')}</Link>
          </Button>
        </div>

        {pipelines.length > 0 && !error && (
          <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label={t('history.title')}>
            {FILTERS.map((key) => (
              <Button
                key={key}
                className="h-11 px-3 aria-pressed:bg-foreground aria-pressed:text-background sm:px-5"
                variant="outline"
                aria-pressed={filter === key}
                onClick={() => changeFilter(key)}
              >
                {t(`history.filter.${key}`)}
                <span className="text-xs tabular-nums opacity-80">{counts[key]}</span>
              </Button>
            ))}
          </div>
        )}

        <ProjectGrid
          pipelines={filtered.slice(0, visibleCount)}
          loading={authLoading || loading}
          error={error}
          onClearFilter={filter === 'all' ? undefined : () => changeFilter('all')}
        />

        {!error && filtered.length > visibleCount && (
          <div className="mt-8 flex justify-center">
            <Button variant="outline" onClick={() => setVisibleCount((count) => count + ITEMS_PER_PAGE)}>
              {t('admin.loadMore')}
            </Button>
          </div>
        )}
      </main>
    </div>
  );
}

export default function HistoryPage() {
  return <AuthGuard><HistoryContent /></AuthGuard>;
}
