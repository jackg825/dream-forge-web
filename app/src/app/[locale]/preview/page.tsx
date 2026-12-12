'use client';

import { useState, useCallback, useRef } from 'react';
import { useTranslations } from 'next-intl';
import dynamic from 'next/dynamic';
import { UserHeader } from '@/components/layout/headers';
import { FileDropZone } from '@/components/preview/FileDropZone';
import { ModelInfoPanel } from '@/components/preview/ModelInfoPanel';
import { ClippingPlaneControls, type ClippingAxis } from '@/components/preview/ClippingPlaneControls';
import { ViewerToolbar } from '@/components/viewer/ViewerToolbar';
import { TranslatedModelViewerErrorBoundary } from '@/components/viewer/ModelViewerErrorBoundary';
import { useLighting } from '@/hooks/useLighting';
import { ACCEPTED_EXTENSIONS, useModelLoader } from '@/hooks/useModelLoader';
import { useFullscreen } from '@/hooks/useFullscreen';
import { cn } from '@/lib/utils';
import type { PreviewCameraView, PreviewDisplayMode } from '@/lib/preview-scene';
import { Link } from '@/i18n/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { AlertCircle, Loader2, FolderOpen, ShieldCheck, ArrowRight } from 'lucide-react';

function ViewerLoading() {
  const t = useTranslations('preview');
  return (
    <div role="status" className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
      <Loader2 className="size-5 animate-spin" />
      {t('loadingViewer')}
    </div>
  );
}

const PreviewViewer = dynamic(
  () => import('@/components/preview/PreviewViewer').then((mod) => mod.PreviewViewer),
  { ssr: false, loading: ViewerLoading }
);

export default function PreviewPage() {
  const t = useTranslations();
  const { model, loading, error, loadFile } = useModelLoader();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const viewerContainerRef = useRef<HTMLDivElement>(null);
  const [viewerContainer, setViewerContainer] = useState<HTMLDivElement | null>(null);
  const handleViewerContainerRef = useCallback((node: HTMLDivElement | null) => {
    viewerContainerRef.current = node;
    setViewerContainer(node);
  }, []);
  const { isFullscreen, isPseudoFullscreen, toggleFullscreen } = useFullscreen(viewerContainerRef);
  const [backgroundColor, setBackgroundColor] = useState('#1f2937');
  const lights = useLighting();

  const [clippingEnabled, setClippingEnabled] = useState(false);
  const [clippingAxis, setClippingAxis] = useState<ClippingAxis>('y');
  const [clippingPosition, setClippingPosition] = useState(50);
  const [clippingInverted, setClippingInverted] = useState(false);
  const [showGrid, setShowGrid] = useState(false);
  const [showAxes, setShowAxes] = useState(false);
  const [autoRotate, setAutoRotate] = useState(false);
  const [cameraView, setCameraView] = useState<PreviewCameraView>('perspective');
  const [orbiting, setOrbiting] = useState(false);
  const [cameraResetKey, setCameraResetKey] = useState(0);
  const [viewMode, setViewMode] = useState<PreviewDisplayMode>('textured');
  const [screenshotStatus, setScreenshotStatus] = useState<'success' | 'error' | null>(null);

  function selectCamera(view: PreviewCameraView) {
    setAutoRotate(false);
    setOrbiting(false);
    setCameraView(view);
    setCameraResetKey((key) => key + 1);
  }

  async function handleFileSelect(file: File) {
    if (!await loadFile(file)) return;
    setScreenshotStatus(null);
    setClippingEnabled(false);
    setClippingPosition(50);
    setClippingInverted(false);
    setViewMode('textured');
    selectCamera('perspective');
  }

  function handleScreenshot() {
    try {
      const canvas = viewerContainerRef.current?.querySelector('canvas');
      if (!canvas) throw new Error('Viewer canvas is unavailable');

      const link = document.createElement('a');
      link.href = canvas.toDataURL('image/png');
      link.download = `dream-forge-preview-${Date.now()}.png`;
      link.click();
      setScreenshotStatus('success');
    } catch (error) {
      console.error('Screenshot failed:', error);
      setScreenshotStatus('error');
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <UserHeader />
      <main className="studio-shell">
        <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="studio-page-title">{t('preview.title')}</h1>
              <Badge variant="secondary">{t('common.free')}</Badge>
            </div>
            {!model && <p className="studio-page-subtitle">{t('preview.subtitle')}</p>}
          </div>
          {model && (
            <Button disabled={loading} variant="outline" onClick={() => fileInputRef.current?.click()}>
              {loading ? <Loader2 className="animate-spin" /> : <FolderOpen />}
              {t(loading ? 'preview.loadingModel' : 'preview.uploadAnotherFile')}
            </Button>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPTED_EXTENSIONS}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) handleFileSelect(file);
              event.target.value = '';
            }}
            className="hidden"
          />
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="min-w-0 space-y-4 lg:col-span-8">
            {error && (
              <div role="alert" className="flex items-start gap-3 rounded-2xl bg-destructive/5 p-4 text-sm text-destructive">
                <AlertCircle className="size-5 shrink-0" />
                <div>
                  <h2 className="font-semibold">{t('preview.failedToLoad')}</h2>
                  <p className="mt-1">{error}</p>
                </div>
              </div>
            )}
            {loading && !model && (
              <Card role="status" className="min-h-80 items-center justify-center sm:min-h-110">
                <Loader2 className="size-9 animate-spin text-primary" />
                <p>{t('preview.loadingModel')}</p>
              </Card>
            )}
            {!model && !loading && <FileDropZone onFileSelect={handleFileSelect} />}
            {!model && (
              <p className="flex items-start gap-2 text-sm leading-relaxed text-muted-foreground">
                <ShieldCheck className="mt-0.5 size-5 shrink-0" />
                {t('preview.localFileHint')}
              </p>
            )}
            {model && (
              <div
                ref={handleViewerContainerRef}
                className={cn(
                  'flex flex-col overflow-hidden rounded-3xl border bg-card',
                  isPseudoFullscreen && 'pseudo-fullscreen pseudo-fullscreen-safe',
                )}
              >
                <div
                  className="flex shrink-0 flex-wrap justify-center gap-1 p-1.5"
                  role="group"
                  aria-label={t('preview.cameraViews.title')}
                >
                  {(['perspective', 'front', 'back', 'left', 'right', 'top'] as const).map((view) => (
                    <Button
                      key={view}
                      size="sm"
                      variant="ghost"
                      className="h-11 min-w-11 flex-1 rounded-xl px-1 text-xs aria-pressed:bg-primary/10 aria-pressed:text-primary sm:text-sm"
                      aria-pressed={!autoRotate && !orbiting && cameraView === view}
                      onClick={() => selectCamera(view)}
                    >
                      {t(`preview.cameraViews.${view}`)}
                    </Button>
                  ))}
                </div>
                <div className={isFullscreen ? 'min-h-0 flex-1' : 'h-[clamp(300px,50dvh,500px)]'}>
                  <TranslatedModelViewerErrorBoundary key={model.group?.uuid ?? model.geometry?.uuid}>
                    <PreviewViewer
                      geometry={model.geometry}
                      group={model.group}
                      backgroundColor={backgroundColor}
                      clippingEnabled={clippingEnabled}
                      clippingAxis={clippingAxis}
                      clippingPosition={clippingPosition}
                      clippingInverted={clippingInverted}
                      cameraView={cameraView}
                      onOrbitStart={() => setOrbiting(true)}
                      cameraResetKey={cameraResetKey}
                      viewMode={viewMode}
                      lighting={lights.lighting}
                      showGrid={showGrid}
                      showAxes={showAxes}
                      autoRotate={autoRotate}
                    />
                  </TranslatedModelViewerErrorBoundary>
                </div>
                <ViewerToolbar
                  backgroundColor={backgroundColor}
                  onBackgroundChange={setBackgroundColor}
                  lights={lights}
                  docked
                  viewMode={viewMode}
                  onViewModeChange={setViewMode}
                  originalAppearance
                  hasTextures
                  showGrid={showGrid}
                  onShowGridChange={setShowGrid}
                  showAxes={showAxes}
                  onShowAxesChange={setShowAxes}
                  autoRotate={autoRotate}
                  onAutoRotateChange={(rotate) => {
                    setAutoRotate(rotate);
                    if (rotate) setOrbiting(true);
                  }}
                  isFullscreen={isFullscreen}
                  onFullscreen={toggleFullscreen}
                  onScreenshot={handleScreenshot}
                  onReset={() => selectCamera('perspective')}
                  portalContainer={viewerContainer}
                />
                {screenshotStatus && (
                  <p
                    className={cn('px-5 py-2 text-sm', screenshotStatus === 'error' && 'text-destructive')}
                    role={screenshotStatus === 'error' ? 'alert' : 'status'}
                  >
                    {t(`preview.screenshot.${screenshotStatus}`)}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="min-w-0 space-y-5 lg:col-span-4">
            {model && (
              <>
                <ClippingPlaneControls
                  enabled={clippingEnabled}
                  onEnabledChange={setClippingEnabled}
                  axis={clippingAxis}
                  onAxisChange={setClippingAxis}
                  position={clippingPosition}
                  onPositionChange={setClippingPosition}
                  inverted={clippingInverted}
                  onInvertedChange={setClippingInverted}
                />
                <ModelInfoPanel info={model.info} />
              </>
            )}
            <Card>
              <CardHeader>
                <CardTitle>{t('preview.tips.title')}</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="list-disc space-y-2 ps-4 text-sm leading-relaxed text-muted-foreground marker:text-primary">
                  {(['rotate', 'zoom', 'pan', 'touch', 'clipping'] as const).map((tip) => (
                    <li key={tip}>{t(`preview.tips.${tip}`)}</li>
                  ))}
                </ul>
              </CardContent>
            </Card>
            {!model && (
              <Card className="bg-foreground text-background">
                <CardContent>
                  <h2 className="mb-3 text-xl font-semibold tracking-tight">{t('preview.cta.title')}</h2>
                  <p className="mb-5 text-sm leading-relaxed opacity-80">{t('preview.cta.description')}</p>
                  <Button asChild>
                    <Link href="/generate">{t('preview.cta.button')} <ArrowRight /></Link>
                  </Button>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
