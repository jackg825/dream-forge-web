'use client';

import { useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { Check, Download, Loader2, RefreshCw, Wrench, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { FillImage } from '@/components/ui/fill-image';
import { OptimizePanel } from '@/components/viewer/OptimizePanel';
import { useAdminPipelineRegeneration, type PreviewAction } from '@/hooks/useAdminPipelineRegeneration';
import { downloadFile } from '@/lib/download';
import { cn } from '@/lib/utils';
import {
  DEFAULT_GEMINI_MODEL, GEMINI_MODEL_OPTIONS, PROVIDER_OPTIONS,
  type AdminPipeline, type ModelProvider, type PipelineMeshAngle,
} from '@/types';
import { isGenerating, PipelineStatusLabel, totalCredits } from './AdminPipelineCard';

interface Props {
  pipeline: AdminPipeline;
  onClose: () => void;
  onPipelineUpdated: () => void;
  refreshing: boolean;
  refreshFailed: boolean;
}

const angles: PipelineMeshAngle[] = ['front', 'back', 'left', 'right'];

function Picture({ url, label }: { url: string; label: string }) {
  return (
    <figure className="min-w-0 flex-1 overflow-hidden rounded-2xl border">
      <div className="relative mx-auto aspect-square max-h-72 bg-muted">
        <FillImage src={url} alt={label} sizes="(min-width: 768px) 320px, 82vw" className="object-contain" />
      </div>
      <figcaption className="p-2 text-center text-xs font-medium">{label}</figcaption>
    </figure>
  );
}

export function PipelineDetailModal({ pipeline, onClose, onPipelineUpdated, refreshing, refreshFailed }: Props) {
  const t = useTranslations();
  const tr = useTranslations('adminPipeline');
  const format = useFormatter();
  const { adminPreview: preview, meshImages, settings, creditsCharged, meshUrl, texturedModelUrl } = pipeline;
  const { processing, submitting, failed, reload, submit } = useAdminPipelineRegeneration(pipeline, onPipelineUpdated);
  const available = angles.filter((direction) => meshImages[direction]?.url);
  const withPreview = available.find((direction) => preview?.meshImages?.[direction]?.url);
  const [angle, setAngle] = useState<PipelineMeshAngle>(withPreview || available[0] || 'front');
  const [provider, setProvider] = useState<ModelProvider>(settings.provider && settings.provider !== 'rodin' ? settings.provider : 'meshy');
  const [action, setAction] = useState<PreviewAction>();
  const [hint, setHint] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [downloadFailed, setDownloadFailed] = useState(false);
  const blocked = refreshing || refreshFailed || submitting || failed || processing || isGenerating(pipeline.status);
  const protectTexture = Boolean(texturedModelUrl || pipeline.texturedModelStoragePath);
  const replacingMesh = action?.kind === 'mesh' || (action?.kind === 'confirm' && !action.angle);
  const image = meshImages[angle];
  const proposed = preview?.meshImages?.[angle];
  const currentModel = GEMINI_MODEL_OPTIONS[settings.geminiModel ?? DEFAULT_GEMINI_MODEL]?.name ??
    GEMINI_MODEL_OPTIONS[DEFAULT_GEMINI_MODEL].name;
  const initialTab = withPreview ? 'views' : processing || preview?.meshUrl || preview?.taskStatus === 'failed' ? 'model' : 'photo';
  const date = (value: string) => format.dateTime(new Date(value), { dateStyle: 'medium', timeStyle: 'short' });

  function targetName(field: string) {
    if (field === 'mesh') return tr('model');
    const direction = angles.find((name) => field === `meshImages.${name}`);
    return direction ? t(`pipeline.angles.${direction}`) : tr('preview');
  }

  async function download(url: string, filename: string) {
    setDownloading(true);
    setDownloadFailed(false);
    try {
      await downloadFile(url, filename);
    } catch (error) {
      console.error('Project download failed', error);
      setDownloadFailed(true);
    } finally {
      setDownloading(false);
    }
  }

  const reviewButtons = (expectedStoragePath: string, direction?: PipelineMeshAngle) => (
    <div className="flex flex-wrap gap-2">
      <Button disabled={blocked || (!direction && protectTexture)} onClick={() => setAction({ kind: 'confirm', angle: direction, expectedStoragePath })}>
        <Check aria-hidden />{tr('replace')}
      </Button>
      <Button variant="outline" disabled={blocked} onClick={() => setAction({ kind: 'reject', angle: direction, expectedStoragePath })}>
        <X aria-hidden />{tr('discard')}
      </Button>
    </div>
  );

  const confirmLabel = action?.kind === 'confirm' ? tr('replace') : action?.kind === 'reject' ? tr('discard') : tr('generate');
  const actionContext = action?.kind === 'image' ? currentModel :
    action?.kind === 'mesh' ? PROVIDER_OPTIONS[action.provider].label :
    action?.angle ? tr('preview') : preview?.provider ? PROVIDER_OPTIONS[preview.provider]?.label : '';

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !submitting) onClose(); }}>
      <DialogContent showCloseButton={false} className="flex max-h-[94dvh] max-w-[calc(100%-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
        <DialogHeader className="flex-row items-center justify-between gap-2 border-b px-4 py-3 text-left sm:px-6">
          <div className="min-w-0">
            <DialogTitle className="flex flex-wrap items-center gap-2 leading-snug">
              {tr('details')} <PipelineStatusLabel status={pipeline.status} />
            </DialogTitle>
            <DialogDescription className="truncate font-mono text-xs">{tr('projectId')} · {pipeline.id}</DialogDescription>
          </div>
          <div className="flex gap-1">
            <Button variant="ghost" size="icon" onClick={reload} disabled={refreshing || submitting} aria-label={t('admin.refresh')}>
              <RefreshCw className={refreshing ? 'motion-safe:animate-spin' : undefined} />
            </Button>
            <DialogClose asChild>
              <Button variant="ghost" size="icon" disabled={submitting} aria-label={t('common.close')}><X /></Button>
            </DialogClose>
          </div>
        </DialogHeader>
        <div className="min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6">
          {(failed || refreshFailed) && (
            <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-destructive/30 p-3 text-sm text-destructive">
              {failed ? tr('actionError') : tr('listError')}
              <Button variant="outline" size="sm" onClick={reload} disabled={refreshing}>{t('admin.refresh')}</Button>
            </div>
          )}
          <div className="grid items-start gap-5 md:grid-cols-[14rem_minmax(0,1fr)] md:gap-7">
            <aside className="min-w-0 space-y-3 [overflow-wrap:anywhere]">
              <div>
                <p className="font-medium">{pipeline.userDisplayName}</p>
                <p className="text-sm text-muted-foreground">{pipeline.userEmail}</p>
                <p className="mt-1 font-mono text-xs text-muted-foreground">{pipeline.userId}</p>
              </div>
              <div className="rounded-2xl bg-muted p-3">
                <p className="font-semibold tabular-nums">{tr('credits', { count: totalCredits(pipeline) })}</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  {tr('chargeSummary', { views: creditsCharged.views ?? 0, mesh: creditsCharged.mesh ?? 0, texture: creditsCharged.texture ?? 0 })}
                </p>
              </div>
              <dl className="grid grid-cols-2 gap-2 text-sm md:grid-cols-1 md:gap-3">
                <div><dt className="text-xs text-muted-foreground">{tr('created')}</dt><dd>{pipeline.createdAt ? date(pipeline.createdAt) : '—'}</dd></div>
                {pipeline.completedAt && <div><dt className="text-xs text-muted-foreground">{tr('completed')}</dt><dd>{date(pipeline.completedAt)}</dd></div>}
                <div><dt className="text-xs text-muted-foreground">{t('selectors.imageGenModel')}</dt><dd>{currentModel || '—'}</dd></div>
                <div><dt className="text-xs text-muted-foreground">{tr('provider')}</dt><dd>{settings.provider ? PROVIDER_OPTIONS[settings.provider]?.label : '—'}</dd></div>
                <div><dt className="text-xs text-muted-foreground">{tr('quality')} / {t('selectors.processingMode')}</dt>
                  <dd>{settings.quality && t.has(`upload.quality.${settings.quality}.label`) ? t(`upload.quality.${settings.quality}.label`) : '—'} · {pipeline.processingMode === 'batch' ? tr('batch') : tr('realtime')}</dd>
                </div>
              </dl>
              {pipeline.status === 'failed' && pipeline.error && <p className="text-sm text-destructive">{pipeline.error}</p>}
            </aside>
            <Tabs defaultValue={initialTab} className="min-w-0 gap-4">
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="photo" className="px-1">{tr('photo')}</TabsTrigger>
                <TabsTrigger value="views" className="px-1">{tr('views')} ({available.length})</TabsTrigger>
                <TabsTrigger value="model" className="px-1">{tr('model')}</TabsTrigger>
              </TabsList>
              <TabsContent value="photo" className="space-y-3">
                {pipeline.inputImages.length ? pipeline.inputImages.map((img, index) => (
                  <div key={img.storagePath} className="relative h-64 overflow-hidden rounded-2xl bg-muted sm:h-96">
                    <FillImage src={img.url} alt={`${tr('photo')} ${index + 1}`} sizes="(min-width: 768px) 560px, 94vw" className="object-contain" />
                  </div>
                )) : <p className="py-8 text-center text-sm text-muted-foreground">{tr('noPhoto')}</p>}
                {pipeline.userDescription && <p className="whitespace-pre-wrap text-sm leading-6 [overflow-wrap:anywhere]">{pipeline.userDescription}</p>}
              </TabsContent>
              <TabsContent value="views" className="space-y-4">
                {available.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">{tr('noViews')}</p>
                ) : (
                  <div className="grid grid-cols-4 gap-2">
                    {available.map((direction) => (
                      <button key={direction} type="button" aria-pressed={angle === direction}
                        onClick={() => { setAngle(direction); setHint(''); }}
                        className={cn('min-w-0 overflow-hidden rounded-xl border-2 pb-1.5 text-xs', angle === direction ? 'border-primary bg-accent text-accent-foreground' : 'border-border')}>
                        <span className="relative mb-1.5 block aspect-square max-h-24 bg-muted">
                          <FillImage src={meshImages[direction]!.url} alt="" sizes="120px" className="object-contain" />
                        </span>
                        {t(`pipeline.angles.${direction}`)}
                        {preview?.meshImages?.[direction] && <span className="block font-medium text-accent-foreground">{tr('preview')}</span>}
                      </button>
                    ))}
                  </div>
                )}
                {image && (
                  <>
                    <div className="flex gap-2">
                      <Picture url={image.url} label={tr('current')} />
                      {proposed && <Picture url={proposed.url} label={tr('preview')} />}
                    </div>
                    {proposed ? reviewButtons(proposed.storagePath, angle) : (
                      <Button disabled={blocked} onClick={() => setAction({ kind: 'image', angle, hint: hint.trim() })}>
                        {tr('generateView')}
                      </Button>
                    )}
                  </>
                )}
              </TabsContent>
              <TabsContent value="model" className="space-y-4">
                {(meshUrl || texturedModelUrl) && (
                  <div className="flex flex-wrap gap-2 border-b pb-4">
                    {meshUrl && (
                      <Button variant="outline" size="sm" disabled={downloading} onClick={() => download(meshUrl, pipeline.meshStoragePath?.split('/').pop() || 'mesh.glb')}>
                        <Download aria-hidden />{tr('downloadMesh')}
                      </Button>
                    )}
                    {texturedModelUrl && (
                      <Button variant="outline" size="sm" disabled={downloading} onClick={() => download(texturedModelUrl, 'textured.glb')}>
                        <Download aria-hidden />{tr('downloadTexture')}
                      </Button>
                    )}
                    {meshUrl && (
                      <Dialog>
                        <DialogTrigger asChild>
                          <Button variant="outline" size="sm"><Wrench aria-hidden />{t('optimize.title')}</Button>
                        </DialogTrigger>
                        <DialogContent className="max-h-[90dvh] overflow-y-auto" aria-describedby={undefined}>
                          <DialogTitle>{t('optimize.title')}</DialogTitle>
                          <OptimizePanel modelUrl={meshUrl} pipelineId={pipeline.id} />
                        </DialogContent>
                      </Dialog>
                    )}
                  </div>
                )}
                {downloadFailed && <p role="alert" className="text-sm text-destructive">{t('download.failed')}</p>}
                {protectTexture && <p className="text-sm text-muted-foreground">{tr('keepTexture')}</p>}
                {processing ? (
                  <p role="status" className="flex items-center gap-2 text-sm"><Loader2 className="size-4 motion-safe:animate-spin" />{tr('processing')}</p>
                ) : preview?.meshUrl && preview.meshStoragePath && preview.taskStatus !== 'failed' ? (
                  <div className="space-y-3 rounded-2xl border bg-muted/50 p-4">
                    <p className="font-medium">{tr('preview')} · {preview.provider && PROVIDER_OPTIONS[preview.provider]?.label}</p>
                    <Button disabled={downloading} variant="outline" onClick={() => download(preview.meshUrl!, 'preview.glb')}>
                      <Download aria-hidden />{tr('downloadPreview')}
                    </Button>
                    {reviewButtons(preview.meshStoragePath)}
                  </div>
                ) : !protectTexture && (
                  <>
                    {preview?.taskStatus === 'failed' && <p className="text-sm text-destructive">{tr('failed')}</p>}
                    {available.length < 4 && <p className="text-sm text-muted-foreground">{tr('needViews')}</p>}
                    <label className="block space-y-1.5 text-sm">
                      <span>{tr('provider')}</span>
                      <select value={provider} disabled={blocked || available.length < 4} onChange={(event) => setProvider(event.target.value as ModelProvider)}
                        className="h-11 w-full rounded-xl border border-input bg-card px-3">
                        {Object.values(PROVIDER_OPTIONS).filter(({ id }) => id !== 'rodin').map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
                      </select>
                    </label>
                    <Button disabled={blocked || available.length < 4} onClick={() => setAction({ kind: 'mesh', provider })}>
                      {tr('generateMesh')}
                    </Button>
                  </>
                )}
              </TabsContent>
            </Tabs>
          </div>
          {Boolean(pipeline.adminActions?.length) && (
            <details className="mt-5 border-t pt-4 text-sm">
              <summary className="cursor-pointer font-medium">{tr('history')} ({pipeline.adminActions?.length})</summary>
              <ul className="mt-2 divide-y">
                {pipeline.adminActions?.slice().reverse().map((entry, index) => (
                  <li key={index} className="flex flex-wrap justify-between gap-1 py-2 text-xs [overflow-wrap:anywhere]">
                    <span>{tr(`actions.${entry.actionType}`)} · {targetName(entry.targetField)} {entry.provider && PROVIDER_OPTIONS[entry.provider]?.label}</span>
                    <span className="text-muted-foreground">{entry.adminEmail}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
        {action && (
          <Dialog open onOpenChange={(open) => { if (!open && !submitting) setAction(undefined); }}>
            <DialogContent showCloseButton={false} className="max-h-[90dvh] overflow-y-auto p-5">
              <DialogHeader>
                <DialogTitle className="leading-snug">{confirmLabel}</DialogTitle>
                <p className="text-sm font-medium">
                  {'angle' in action && action.angle ? t(`pipeline.angles.${action.angle}`) : tr('model')} · {actionContext}
                </p>
                <DialogDescription>{action.kind === 'confirm' ? tr('replaceWarning') : action.kind === 'reject' ? tr('discardWarning') : tr('cost')}</DialogDescription>
              </DialogHeader>
              {action.kind === 'image' && (
                <label className="space-y-2 text-sm">
                  <span>{t('regenerate.dialog.hintLabel')}</span>
                  <textarea className="w-full rounded-xl border border-input bg-background p-3" rows={3}
                    placeholder={t('regenerate.dialog.hintPlaceholder')} maxLength={100} disabled={submitting}
                    value={hint} onChange={(event) => setHint(event.target.value)} />
                </label>
              )}
              <DialogFooter>
                <DialogClose asChild><Button disabled={submitting} variant="outline">{t('common.cancel')}</Button></DialogClose>
                <Button disabled={blocked || (protectTexture && replacingMesh)}
                  variant={action.kind === 'reject' ? 'destructive' : 'default'}
                  onClick={async () => {
                    await submit(action.kind === 'image' ? { ...action, hint: hint.trim() } : action);
                    setAction(undefined);
                  }}>
                  {submitting && <Loader2 className="motion-safe:animate-spin" />}{confirmLabel}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </DialogContent>
    </Dialog>
  );
}
