'use client';

import { useTranslations } from 'next-intl';
import { ArrowRight, Plus } from 'lucide-react';
import { AuthGuard } from '@/components/auth/AuthGuard';
import { UserHeader } from '@/components/layout/headers';
import { ProjectGrid } from '@/components/history/ProjectGrid';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { usePipelines } from '@/hooks/usePipelines';
import { Link } from '@/i18n/navigation';

function DashboardContent() {
  const t = useTranslations();
  const { user, loading: authLoading } = useAuth();
  const { pipelines, loading, error } = usePipelines(user?.uid, undefined, 3);

  return (
    <div className="min-h-screen bg-background">
      <UserHeader />
      <main className="studio-shell">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div className="min-w-0">
            <h1 className="studio-page-title wrap-anywhere">
              {t('dashboard.welcomeBack', { name: user?.displayName || t('common.user') })}
            </h1>
            <p className="studio-page-subtitle">{t('dashboard.subtitle')}</p>
          </div>
          <Button asChild size="lg">
            <Link href="/generate"><Plus /> {t('dashboard.startCreating')}</Link>
          </Button>
        </div>

        <dl className="my-8 grid grid-cols-2 gap-4 border-y py-5 sm:grid-cols-[auto_auto_1fr] sm:items-center sm:gap-10">
          <div>
            <dt className="text-sm text-muted-foreground">{t('dashboard.availableCredits')}</dt>
            <dd className="mt-1 text-3xl font-semibold tabular-nums">{user?.credits ?? '–'}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">{t('dashboard.totalGenerations')}</dt>
            <dd className="mt-1 text-3xl font-semibold tabular-nums">{user?.totalGenerated ?? '–'}</dd>
          </div>
          <div className="col-span-2 max-w-xs text-sm leading-relaxed text-muted-foreground sm:col-span-1 sm:justify-self-end">
            <dt className="sr-only">{t('dashboard.availableCredits')}</dt>
            <dd>{t('dashboard.creditEquation')}</dd>
          </div>
        </dl>

        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-semibold tracking-tight">{t('dashboard.recentGenerations')}</h2>
          <Button asChild variant="link" className="px-0">
            <Link href="/dashboard/history">{t('dashboard.viewAll')} <ArrowRight /></Link>
          </Button>
        </div>
        <ProjectGrid pipelines={pipelines} loading={authLoading || loading} error={error} />
      </main>
    </div>
  );
}

export default function DashboardPage() {
  return <AuthGuard><DashboardContent /></AuthGuard>;
}
