'use client';

import { useState, useEffect, Suspense, useCallback, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import dynamic from 'next/dynamic';
import { AuthGuard } from '@/components/auth/AuthGuard';
import { ViewerToolbar } from '@/components/viewer/ViewerToolbar';
import { DownloadPanel } from '@/components/viewer/DownloadPanel';
import { useLighting } from '@/hooks/useLighting';
import { useFullscreen } from '@/hooks/useFullscreen';
import { useARLaunch } from '@/hooks/useARLaunch';
import { cn } from '@/lib/utils';
import { LoadingSpinner } from '@/components/viewer/LoadingSpinner';
import { useJob, useJobStatusPolling } from '@/hooks/useJobs';
import { refreshJobUrls } from '@/lib/refresh-job-urls';
import { Link, useRouter } from '@/i18n/navigation';
import { deferStateUpdate } from '@/lib/defer-state-update';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { FillImage } from '@/components/ui/fill-image';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  XCircle,
  Loader2,
  RefreshCw,
  Download,
} from 'lucide-react';
import type { JobStatus, ViewMode } from '@/types';
import type { ModelViewerRef } from '@/components/viewer/ModelViewer';
import { TranslatedModelViewerErrorBoundary } from '@/components/viewer/ModelViewerErrorBoundary';

// Dynamic import for ModelViewer to avoid SSR issues with Three.js
const ModelViewer = dynamic(
  () => import('@/components/viewer/ModelViewer').then((mod) => mod.ModelViewer),
  {
    ssr: false,
    loading: () => <div className="flex h-full items-center justify-center"><Loader2 className="size-8 animate-spin" /></div>,
  }
);

function ViewerContentInner() {
  const id = useSearchParams().get('id');
  const jobId = id && !id.includes('/') ? id : null;
  return <JobViewer key={jobId} jobId={jobId} />;
}

function JobViewer({ jobId }: { jobId: string | null }) {
  const t = useTranslations();
  const router = useRouter();

  const { job, loading: jobLoading, error: jobError } = useJob(jobId || '');

  // Viewer state
  const [backgroundColor, setBackgroundColor] = useState('#1f2937');
  const [viewMode, setViewMode] = useState<ViewMode>('clay');
  const [showGrid, setShowGrid] = useState(true);
  const [showAxes, setShowAxes] = useState(false);
  const [autoRotate, setAutoRotate] = useState(false);

  // Lighting state
  const lights = useLighting();

  const [screenshotStatus, setScreenshotStatus] = useState<'success' | 'error' | null>(null);

  // Refs
  const viewerContainerRef = useRef<HTMLDivElement>(null);
  const modelViewerRef = useRef<ModelViewerRef>(null);
  const [viewerContainer, setViewerContainer] = useState<HTMLDivElement | null>(null);
  const handleViewerContainerRef = useCallback((node: HTMLDivElement | null) => {
    viewerContainerRef.current = node;
    setViewerContainer(node);
  }, []);

  // Only model formats supported by the viewer are passed to Three.js.
  const [retryUrl, setRetryUrl] = useState<{ source: string; url: string } | null>(null);
  const sourceUrl = job?.outputModelUrl ?? '';
  const modelUrl = retryUrl?.source === sourceUrl ? retryUrl.url : sourceUrl;

  async function retryModel() {
    if (!job) return;
    // The loader caches rejected requests. Evict the failing key even if
    // signing returns the same URL or the refresh service is unavailable.
    const { clearModelCache } = await import('@/components/viewer/ModelViewer');
    clearModelCache(modelUrl);
    try {
      const { outputModelUrl } = await refreshJobUrls(job);
      if (outputModelUrl) setRetryUrl({ source: sourceUrl, url: outputModelUrl });
    } catch (error) {
      console.warn('Could not refresh model URL, retrying the current link:', error);
    }
  }

  const canPreview = /\.(glb|gltf|fbx|stl)(?:$|[?#])/i.test(modelUrl);

  const hasTextures = /\.(glb|gltf|fbx)(?:$|[?#])/i.test(modelUrl);

  // Set default view mode based on printer type when job loads
  useEffect(() => {
    if (job?.settings.printerType) {
      const defaultMode: ViewMode =
        job.settings.printerType === 'fdm' ? 'clay' : hasTextures ? 'textured' : 'clay';
      return deferStateUpdate(() => setViewMode(defaultMode));
    }
  }, [job?.settings.printerType, hasTextures]);

  // Fullscreen hook with iOS fallback
  const {
    isFullscreen,
    isPseudoFullscreen,
    toggleFullscreen,
  } = useFullscreen(viewerContainerRef);

  // AR hook for mobile preview
  const {
    isARSupported,
    isLoading: arLoading,
    launchAR,
  } = useARLaunch({
    glbUrl: /\.glb(?:$|[?#])/i.test(modelUrl) ? modelUrl : '',
    usdzUrl: job?.downloadFiles?.find((file) => /\.usdz$/i.test(file.name))?.url,
  });

  // Handlers
  const handleScreenshot = useCallback(() => {
    try {
      const dataUrl = modelViewerRef.current?.takeScreenshot();
      if (!dataUrl) throw new Error('Viewer canvas is unavailable');
      const link = document.createElement('a');
      link.download = `model-screenshot-${Date.now()}.png`;
      link.href = dataUrl;
      link.click();
      setScreenshotStatus('success');
    } catch (error) {
      console.error('Screenshot failed:', error);
      setScreenshotStatus('error');
    }
  }, []);

  const handleReset = useCallback(() => {
    setAutoRotate(false);
    modelViewerRef.current?.resetCamera();
  }, []);

  // Poll for status if job is not yet completed or failed
  const isProcessing = job?.status && !['completed', 'failed'].includes(job.status);
  const { status: polledStatus } = useJobStatusPolling(jobId || '', isProcessing || false);

  // Use polled status if available, otherwise fall back to job status
  const currentStatus = (polledStatus?.status || job?.status) as JobStatus | undefined;

  // Get translated status message
  const getStatusMessage = (status: JobStatus): string => {
    const statusMap: Record<JobStatus, string> = {
      'pending': t('status.pending'),
      'generating-views': t('status.generatingViews'),
      'generating-model': t('status.generatingModel'),
      'downloading-model': t('status.downloadingModel'),
      'uploading-storage': t('status.uploadingStorage'),
      'completed': t('status.completed'),
      'failed': t('status.failed'),
    };
    return statusMap[status] || status;
  };

  // Redirect if no jobId
  useEffect(() => {
    if (!jobId) {
      router.replace('/dashboard');
    }
  }, [jobId, router]);

  // No jobId state
  if (!jobId) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-5 py-12">
        <LoadingSpinner message={t('viewer.redirecting')} />
      </div>
    );
  }

  // Loading state
  if (jobLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-5 py-12">
        <LoadingSpinner message={t('viewer.loadingJob')} />
      </div>
    );
  }

  // Error state
  if (jobError || !job) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-5 py-12">
        <Card className="w-full max-w-lg rounded-[28px] border-0 px-3 py-10 shadow-sm">
          <CardContent className="px-7 text-center">
            <XCircle className="mx-auto mb-6 h-10 w-10 text-destructive" />
            <h1 className="mb-4 text-[28px] font-semibold tracking-tight">{t('viewer.jobNotFound')}</h1>
            <p className="mb-8 text-[15px] leading-relaxed text-muted-foreground">
              {t('viewer.jobNotFoundDescription')}
            </p>
            <Button asChild className="h-11 rounded-full px-6">
              <Link href="/dashboard">{t('viewer.backToDashboard')}</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card">
        <div className="store-container flex flex-wrap items-center gap-3 py-3">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/dashboard" aria-label={t('viewer.backToDashboard')}>
              <ArrowLeft />
            </Link>
          </Button>
          <h1 className="min-w-0 flex-1 text-lg font-semibold tracking-tight">{t('viewer.title')}</h1>
          {job.status === 'completed' && modelUrl ? (
            <Button asChild className="lg:hidden">
              <a href="#model-files"><Download /> {t('download.downloadButton')}</a>
            </Button>
          ) : (
            <StatusBadge status={job.status} />
          )}
        </div>
      </header>
      <main className="store-container py-5">
        {/* Processing state */}
        {isProcessing && currentStatus && (
          <Card className="mx-auto max-w-3xl rounded-[28px] border-border bg-card">
            <CardContent className="px-5 py-12 sm:px-10 sm:py-16">
              <div className="text-center">
                <ProgressSteps currentStatus={currentStatus} />

                <LoadingSpinner
                  message={getStatusMessage(currentStatus)}
                />

                <div className="mt-6 max-w-md mx-auto">
                  <div className="flex items-center justify-center gap-3 text-sm text-muted-foreground">
                    <div className="relative h-14 w-14 overflow-hidden rounded-xl ring-1 ring-border">
                      <FillImage
                        src={job.inputImageUrl}
                        alt={t('viewer.sourceImage')}
                        className="object-cover"
                        sizes="56px"
                      />
                    </div>
                    <span className="text-xs">
                      {job.settings.quality === 'fine'
                        ? t('viewer.estimatedTime.fine')
                        : job.settings.quality === 'standard'
                        ? t('viewer.estimatedTime.standard')
                        : t('viewer.estimatedTime.draft')}
                    </span>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Failed state */}
        {job.status === 'failed' && (
          <Card className="mx-auto max-w-3xl rounded-[28px] border-destructive/30 bg-card">
            <CardContent className="px-6 py-14 text-center sm:px-10 sm:py-20">
              <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-destructive/10">
                <XCircle className="h-8 w-8 text-destructive" />
              </div>
              <h2 className="mb-4 text-[28px] font-semibold tracking-tight text-foreground">
                {t('viewer.generationFailed')}
              </h2>
              <p className="mb-5 text-[15px] leading-relaxed text-muted-foreground">
                {job.error || t('viewer.errorOccurred')}
              </p>
              <Button asChild className="h-11 rounded-full px-6">
                <Link href="/generate" className="gap-2">
                  <RefreshCw className="h-4 w-4" />
                  {t('viewer.tryAgain')}
                </Link>
              </Button>
            </CardContent>
          </Card>
        )}

        {job.status === 'completed' && !modelUrl && (
          <div role="alert" className="store-card mx-auto max-w-lg space-y-5 p-8 text-center">
            <p>{t('viewer.modelUnavailable')}</p>
            <Button onClick={() => window.location.reload()}>{t('common.retry')}</Button>
          </div>
        )}

        {job.status === 'completed' && modelUrl && (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
            {canPreview ? (
              <div
                ref={handleViewerContainerRef}
                className={cn(
                  'flex h-[clamp(355px,68dvh,760px)] flex-col self-start overflow-hidden rounded-3xl border bg-card lg:h-[calc(100dvh-7rem)] lg:min-h-96',
                  isPseudoFullscreen && 'pseudo-fullscreen pseudo-fullscreen-safe',
                )}
              >
                <div className="min-h-0 flex-1">
                  <TranslatedModelViewerErrorBoundary key={modelUrl} onRetry={retryModel}>
                    <ModelViewer
                      ref={modelViewerRef}
                      modelUrl={modelUrl}
                      viewMode={viewMode}
                      backgroundColor={backgroundColor}
                      autoOrient
                      showGrid={showGrid}
                      showAxes={showAxes}
                      autoRotate={autoRotate}
                      lighting={lights.lighting}
                    />
                  </TranslatedModelViewerErrorBoundary>
                </div>
                <ViewerToolbar
                  viewMode={viewMode}
                  onViewModeChange={setViewMode}
                  hasTextures={hasTextures}
                  backgroundColor={backgroundColor}
                  onBackgroundChange={setBackgroundColor}
                  showGrid={showGrid}
                  onShowGridChange={setShowGrid}
                  showAxes={showAxes}
                  onShowAxesChange={setShowAxes}
                  autoRotate={autoRotate}
                  onAutoRotateChange={setAutoRotate}
                  lights={lights}
                  docked
                  onScreenshot={handleScreenshot}
                  onFullscreen={toggleFullscreen}
                  isFullscreen={isFullscreen}
                  onReset={handleReset}
                  onAR={launchAR}
                  arLoading={arLoading}
                  arSupported={isARSupported}
                  portalContainer={viewerContainer}
                />
                {screenshotStatus && (
                  <p className="px-4 pb-3 text-center text-sm" role={screenshotStatus === 'error' ? 'alert' : 'status'}>
                    {t(`preview.screenshot.${screenshotStatus}`)}
                  </p>
                )}
              </div>
            ) : (
              <p className="store-card self-start p-6">{t('viewer.errorBoundary.cannotLoadModel')}</p>
            )}
            <aside id="model-files" className="min-w-0 scroll-mt-4 space-y-4" tabIndex={-1}>
              <DownloadPanel
                modelUrl={modelUrl}
                downloadFiles={job.downloadFiles}
                jobId={job.id}
                currentFormat={job.settings.format}
              />
              {job.inputImageUrl && (
                <Card>
                  <CardContent>
                    <h2 className="mb-4 text-sm font-semibold">{t('viewer.sourceImage')}</h2>
                    <div className="relative aspect-video overflow-hidden rounded-xl bg-muted">
                      <FillImage
                        src={job.inputImageUrl}
                        alt={t('viewer.sourceImage')}
                        className="object-contain"
                        sizes="(min-width: 1024px) 320px, 100vw"
                      />
                    </div>
                  </CardContent>
                </Card>
              )}
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}

// Progress steps component
function ProgressSteps({ currentStatus }: { currentStatus: JobStatus }) {
  const t = useTranslations();

  const PROGRESS_STEPS: { status: JobStatus; label: string }[] = [
    { status: 'pending', label: t('viewer.progress.queue') },
    { status: 'generating-views', label: t('viewer.progress.views') },
    { status: 'generating-model', label: t('viewer.progress.model') },
    { status: 'downloading-model', label: t('viewer.progress.download') },
    { status: 'uploading-storage', label: t('viewer.progress.done') },
  ];

  const currentIndex = PROGRESS_STEPS.findIndex((s) => s.status === currentStatus);

  return (
    <ol className="mx-auto mb-10 grid max-w-md grid-cols-5 gap-2 sm:gap-4">
      {PROGRESS_STEPS.map((step, index) => {
        const isActive = index === currentIndex;
        const isCompleted = index < currentIndex;

        return (
          <li key={step.status} className="flex min-w-0 flex-col items-center" aria-current={isActive ? 'step' : undefined}>
            <div
              className={cn(
                'flex h-8 w-8 items-center justify-center rounded-full text-xs font-medium transition-colors sm:h-9 sm:w-9',
                isActive
                  ? 'bg-primary text-primary-foreground ring-4 ring-primary/20'
                  : isCompleted
                    ? 'bg-green-500 text-white'
                    : 'bg-muted text-muted-foreground'
              )}
            >
              {isCompleted ? <CheckCircle2 className="h-4 w-4" /> : index + 1}
            </div>
            <span className={cn('mt-3 text-center text-[11px] leading-relaxed', isActive ? 'font-medium text-primary' : 'text-muted-foreground')}>
              {step.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function StatusBadge({ status }: { status: string }) {
  const t = useTranslations();

  const getConfig = (status: string) => {
    switch (status) {
      case 'completed':
        return {
          icon: CheckCircle2,
          className: 'bg-green-500/20 text-green-800 dark:text-green-300 border-green-500/30',
          label: t('status.badge.completed'),
        };
      case 'failed':
        return {
          icon: XCircle,
          className: 'bg-red-500/20 text-red-800 dark:text-red-300 border-red-500/30',
          label: t('status.badge.failed'),
        };
      case 'pending':
        return {
          icon: Clock,
          className: 'bg-yellow-500/20 text-yellow-800 dark:text-yellow-300 border-yellow-500/30',
          label: t('status.badge.pending'),
        };
      default:
        return {
          icon: Loader2,
          className: 'bg-blue-500/20 text-blue-800 dark:text-blue-300 border-blue-500/30',
          label: t('status.badge.processing'),
        };
    }
  };

  const config = getConfig(status);
  const Icon = config.icon;
  const isProcessing = !['completed', 'failed', 'pending'].includes(status);

  return (
    <Badge variant="outline" className={config.className}>
      <Icon className={`mr-1 h-3 w-3 ${isProcessing ? 'animate-spin' : ''}`} />
      {config.label}
    </Badge>
  );
}

function ViewerContent() {
  const t = useTranslations();

  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background px-5">
          <LoadingSpinner message={t('common.loading')} />
        </div>
      }
    >
      <ViewerContentInner />
    </Suspense>
  );
}

export default function ViewerPage() {
  return (
    <AuthGuard>
      <ViewerContent />
    </AuthGuard>
  );
}
