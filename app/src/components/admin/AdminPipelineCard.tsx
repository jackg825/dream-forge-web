'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { AlertCircle, Box, CheckCircle2, ChevronRight, Clock, Loader2, Palette } from 'lucide-react';
import { FillImage } from '@/components/ui/fill-image';
import { cn } from '@/lib/utils';
import { PROVIDER_OPTIONS, type AdminPipeline, type PipelineStatus } from '@/types';

export const STATUS_LABELS = {
  draft: 'draft',
  'batch-queued': 'batchQueued',
  'batch-processing': 'batchProcessing',
  'generating-images': 'generatingImages',
  'images-ready': 'imagesReady',
  'generating-mesh': 'generatingMesh',
  'mesh-ready': 'meshReady',
  'generating-texture': 'generatingTexture',
  completed: 'completed',
  failed: 'failed',
} as const satisfies Record<PipelineStatus, string>;

export function isGenerating(status: PipelineStatus) {
  return status.startsWith('generating-') || status.startsWith('batch-');
}

export function PipelineStatusLabel({ status }: { status: PipelineStatus }) {
  const t = useTranslations('adminStatus');
  const busy = isGenerating(status);
  const Icon = busy ? Loader2 : status === 'failed' ? AlertCircle : status === 'draft' ? Clock : CheckCircle2;
  return (
    <span className={cn(
      'inline-flex items-center gap-1.5 text-xs font-medium',
      status === 'failed' && 'text-destructive',
      status === 'draft' && 'text-muted-foreground',
      busy && 'text-accent-foreground',
    )}>
      <Icon className={cn('size-3.5 shrink-0', busy && 'motion-safe:animate-spin')} aria-hidden />
      {t(STATUS_LABELS[status])}
    </span>
  );
}

export function totalCredits({ creditsCharged }: AdminPipeline) {
  return (creditsCharged.views ?? 0) + (creditsCharged.mesh ?? 0) + (creditsCharged.texture ?? 0);
}

export function AdminPipelineCard({ pipeline, onClick }: { pipeline: AdminPipeline; onClick: () => void }) {
  const t = useTranslations();
  const format = useFormatter();
  const image = pipeline.inputImages[0]?.url || pipeline.meshImages?.front?.url;
  const { provider } = pipeline.settings;
  const preview = pipeline.adminPreview;
  const processing = preview?.taskStatus === 'pending' || preview?.taskStatus === 'processing';
  const hasPreview = preview?.meshUrl || Object.keys(preview?.meshImages ?? {}).length > 0;

  return (
    <button
      type="button"
      onClick={onClick}
      className="group grid w-full grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-4 text-left transition-colors hover:bg-muted/60 focus-visible:z-10 focus-visible:outline-offset-[-3px] lg:grid-cols-[3.5rem_minmax(0,1fr)_10rem_9rem_8rem_5rem_1rem] lg:gap-4 lg:px-6"
    >
      <span className="relative row-span-2 grid aspect-square place-items-center overflow-hidden rounded-xl border bg-muted lg:row-auto">
        {image ? <FillImage src={image} alt="" sizes="56px" className="object-cover" /> :
          <Box aria-hidden className="size-6 text-muted-foreground" />}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium">{pipeline.userDisplayName}</span>
        <span className="block truncate text-xs text-muted-foreground">{pipeline.userEmail}</span>
        {(processing || hasPreview) && (
          <span className="block truncate text-xs font-medium text-accent-foreground">
            {processing ? t('adminPipeline.processing') : t('adminPipeline.pending')}
          </span>
        )}
        {pipeline.status === 'failed' && pipeline.error &&
          <span className="block truncate text-xs text-destructive">{pipeline.error}</span>}
      </span>
      <span className="col-start-2 row-start-2 flex flex-wrap items-center gap-x-3 gap-y-1 lg:col-auto lg:row-auto">
        <PipelineStatusLabel status={pipeline.status} />
        <span className="text-xs text-muted-foreground lg:hidden">
          {t('adminPipeline.credits', { count: totalCredits(pipeline) })}
        </span>
      </span>
      <span className="hidden items-center gap-1.5 text-xs lg:flex">
        {pipeline.texturedModelUrl ? <Palette className="size-4" aria-label={t('selectors.texture')} /> :
          pipeline.meshUrl && <Box className="size-4" aria-label={t('selectors.mesh')} />}
        {provider ? PROVIDER_OPTIONS[provider]?.label : '—'}
      </span>
      <span className="hidden text-xs tabular-nums text-muted-foreground lg:block">
        {pipeline.createdAt ? format.dateTime(new Date(pipeline.createdAt), {
          month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
        }) : '—'}
      </span>
      <span className="hidden text-right text-sm tabular-nums lg:block">{totalCredits(pipeline)}</span>
      <ChevronRight aria-hidden className="col-start-3 row-span-2 row-start-1 size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 lg:col-auto lg:row-auto" />
    </button>
  );
}
