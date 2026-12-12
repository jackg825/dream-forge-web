'use client';

import { useLocale, useTranslations } from 'next-intl';
import { AlertCircle, ArrowRight, Box, CheckCircle, Clock, Loader2, Palette } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Badge } from '@/components/ui/badge';
import { FillImage } from '@/components/ui/fill-image';
import { ProviderBadge } from '@/components/ui/provider-badge';
import { projectStages } from '@/lib/project-history';
import type { Pipeline } from '@/types';

const actions = {
  pending: { label: 'continue', icon: Clock },
  processing: { label: 'viewProgress', icon: Loader2 },
  completed: { label: 'viewResult', icon: CheckCircle },
  failed: { label: 'retry', icon: AlertCircle },
};

export function PipelineCard({ pipeline }: { pipeline: Pipeline }) {
  const t = useTranslations();
  const locale = useLocale();
  const stage = projectStages[pipeline.status];
  const { icon: StatusIcon, label } = actions[stage.filter];
  const preview = pipeline.meshImages?.front?.url || pipeline.inputImages[0]?.url;
  const { views = 0, mesh = 0, texture = 0 } = pipeline.creditsCharged;
  const totalCredits = views + mesh + texture;

  return (
    <Link
      href={`/generate?id=${encodeURIComponent(pipeline.id)}`}
      className="store-card group flex min-w-0 flex-col overflow-hidden transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
    >
      <div className="relative flex aspect-[4/3] items-center justify-center bg-muted">
        {preview ? (
          <FillImage
            src={preview}
            alt=""
            className="object-contain p-4 transition-transform duration-300 group-hover:scale-[1.03]"
            sizes="(min-width: 1024px) 350px, (min-width: 640px) 50vw, 100vw"
          />
        ) : (
          <Box className="size-10 text-muted-foreground" />
        )}
        <Badge
          variant={stage.filter === 'failed' ? 'destructive' : 'secondary'}
          className={`absolute left-3 top-3 gap-1 px-3 py-1 ${stage.filter === 'failed' ? '' : 'bg-card text-card-foreground'}`}
        >
          <StatusIcon className={stage.filter === 'processing' ? 'animate-spin' : ''} />
          {t(`adminStatus.${stage.label}`)}
        </Badge>
      </div>
      <div className="flex flex-1 flex-col gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
          <time dateTime={pipeline.createdAt.toISOString()}>
            {pipeline.createdAt.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })}
          </time>
          {totalCredits > 0 && <span>{totalCredits} {t('pipeline.credits.points')}</span>}
        </div>
        <div className="mt-auto flex flex-wrap items-center gap-2 text-xs">
          <ProviderBadge provider={pipeline.settings.provider} size="sm" />
          {pipeline.meshUrl && <Box className="size-4" aria-label={t('selectors.mesh')} />}
          {pipeline.texturedModelUrl && <Palette className="size-4" aria-label={t('selectors.texture')} />}
          <span className="ms-auto inline-flex items-center gap-2 text-sm font-semibold text-primary">
            {t(`pipelineCard.${label}`)}
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
          </span>
        </div>
      </div>
    </Link>
  );
}
