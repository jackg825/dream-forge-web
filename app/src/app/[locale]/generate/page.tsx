'use client';

import { Suspense, useState } from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { UserHeader } from '@/components/layout/headers';
import { PhotoStudio } from '@/components/generate/PhotoStudio';
import { NoCreditsModal } from '@/components/credits/NoCreditsModal';
import { Skeleton } from '@/components/ui/skeleton';

const PipelineFlow = dynamic(() => import('@/components/generate/PipelineFlow').then(m => m.PipelineFlow), {
  loading: () => <Skeleton className="h-80" />,
});

function Workspace() {
  const query = useSearchParams();
  const t = useTranslations('studio');
  const [showCredits, setShowCredits] = useState(false);
  if (!query.get('id') && query.get('mode') !== 'cloud') {
    const sample = query.get('example') === 'champ';
    return <PhotoStudio key={String(sample)} sample={sample} pick={query.get('start') === 'photo'} />;
  }

  return (
    <>
      <div className="mb-8">
        <Link href="/generate" className="inline-flex py-2 text-sm font-medium text-muted-foreground hover:underline">← {t('local')}</Link>
        <h1 className="studio-page-title">{t('cloud')}</h1>
        <p className="studio-page-subtitle">{t('cloudInfo')}</p>
      </div>
      <PipelineFlow onNoCredits={() => setShowCredits(true)} />
      <NoCreditsModal isOpen={showCredits} onClose={() => setShowCredits(false)} />
    </>
  );
}

export default function GeneratePage() {
  return (
    <>
      <UserHeader />
      <main className="studio-shell">
        <Suspense fallback={<Skeleton className="h-96" />}><Workspace /></Suspense>
      </main>
    </>
  );
}
