'use client';

import type { ReactElement } from 'react';
import {
  Axis3D, Box, Camera, Check, Eye, Grid3X3, Loader2, Maximize,
  Minimize, RotateCw, RotateCcw, Sun,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { LightingControls } from './LightingControls';
import type { ViewMode } from '@/types';
import type { UseLightingReturn } from '@/hooks/useLighting';
import { cn } from '@/lib/utils';

interface ViewerToolbarProps {
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  hasTextures: boolean;
  originalAppearance?: boolean;
  backgroundColor: string;
  onBackgroundChange: (color: string) => void;
  showGrid: boolean;
  onShowGridChange: (show: boolean) => void;
  showAxes: boolean;
  onShowAxesChange: (show: boolean) => void;
  autoRotate: boolean;
  onAutoRotateChange: (rotate: boolean) => void;
  lights?: UseLightingReturn;
  docked?: boolean;
  onScreenshot: () => void;
  onFullscreen: () => void;
  isFullscreen: boolean;
  onReset: () => void;
  onAR?: () => void;
  arLoading?: boolean;
  arSupported?: boolean;
  portalContainer?: HTMLElement | null;
}

const BACKGROUNDS = {
  white: '#ffffff',
  gray: '#f3f4f6',
  dark: '#1f2937',
  black: '#000000',
};

function ToolTip({ label, children, container }: {
  label: string;
  children: ReactElement;
  container?: HTMLElement | null;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent container={container}>{label}</TooltipContent>
    </Tooltip>
  );
}

export function ViewerToolbar({
  viewMode, onViewModeChange, hasTextures, originalAppearance = false,
  backgroundColor, onBackgroundChange,
  showGrid, onShowGridChange, showAxes, onShowAxesChange, autoRotate, onAutoRotateChange,
  lights, docked = false,
  onScreenshot, onFullscreen, isFullscreen, onReset, onAR, arLoading, arSupported, portalContainer,
}: ViewerToolbarProps) {
  const t = useTranslations('controls');
  const container = isFullscreen ? portalContainer : undefined;
  const modeLabel = (mode: ViewMode) =>
    mode === 'textured' && originalAppearance ? t('original') : t(`viewMode.${mode}`);
  const fullscreenLabel = isFullscreen ? t('exitFullscreen') : t('fullscreen');
  const popoverStyle = 'w-80 max-w-[calc(100vw-1rem)] max-h-[var(--radix-popover-content-available-height)] overflow-auto rounded-2xl';
  const toolStyle = 'h-11 min-w-11 px-0 has-[>svg]:px-0 md:px-3 md:has-[>svg]:px-3';

  return (
    <TooltipProvider delayDuration={200}>
      <div className={cn(
        'flex shrink-0 flex-wrap items-center justify-center bg-card p-1 text-card-foreground sm:gap-1 sm:p-2',
        !docked && 'absolute inset-x-2 bottom-2 z-10 mx-auto w-fit max-w-[calc(100%-1rem)] rounded-2xl shadow-md'
      )}>
        <Popover>
          <ToolTip label={modeLabel(viewMode)} container={container}>
            <PopoverTrigger asChild>
              <Button variant="ghost" className={toolStyle} aria-label={modeLabel(viewMode)}>
                <Eye />
                <span className="hidden md:inline">{modeLabel(viewMode)}</span>
              </Button>
            </PopoverTrigger>
          </ToolTip>
          <PopoverContent container={container} side="top" collisionPadding={8} className={popoverStyle}>
            <div className="flex flex-wrap gap-1 rounded-xl bg-muted p-1">
              {(['textured', 'clay', 'wireframe'] as const).map((mode) => (
                (mode !== 'textured' || hasTextures) && (
                  <Button
                    key={mode}
                    variant="ghost"
                    size="sm"
                    className="h-11 flex-1 rounded-lg px-2 text-xs aria-pressed:bg-card aria-pressed:shadow-sm"
                    onClick={() => onViewModeChange(mode)}
                    aria-pressed={viewMode === mode}
                  >
                    {modeLabel(mode)}
                  </Button>
                )
              ))}
            </div>
            <p className="mb-2 mt-4 text-sm font-medium">{t('background')}</p>
            <div className="mb-3 flex gap-3">
              {Object.entries(BACKGROUNDS).map(([name, color]) => (
                <button
                  key={color}
                  className="flex size-11 items-center justify-center rounded-full border aria-pressed:ring-2 aria-pressed:ring-primary aria-pressed:ring-offset-2"
                  aria-label={t(`backgroundColor.${name}`)}
                  aria-pressed={backgroundColor === color}
                  style={{ backgroundColor: color }}
                  onClick={() => onBackgroundChange(color)}
                >
                  {backgroundColor === color && (
                    <Check className={name === 'dark' || name === 'black' ? 'size-4 text-white' : 'size-4 text-black'} />
                  )}
                </button>
              ))}
            </div>
            {[
              { key: 'grid', icon: Grid3X3, value: showGrid, onChange: onShowGridChange },
              { key: 'axes', icon: Axis3D, value: showAxes, onChange: onShowAxesChange },
              { key: 'autoRotate', icon: RotateCw, value: autoRotate, onChange: onAutoRotateChange },
            ].map(({ key, icon: Icon, value, onChange }) => (
              <Button
                key={key}
                variant="ghost"
                className="h-11 w-full justify-start rounded-xl aria-pressed:text-primary"
                aria-pressed={value}
                onClick={() => onChange(!value)}
              >
                <Icon />
                {t(key)}
                {value && <Check className="ms-auto" />}
              </Button>
            ))}
          </PopoverContent>
        </Popover>

        {lights && (
          <Popover>
            <ToolTip label={t('lightingControl')} container={container}>
              <PopoverTrigger asChild>
                <Button variant="ghost" className={toolStyle} aria-label={t('lightingControl')}>
                  <Sun />
                  <span className="hidden md:inline">{t('lighting')}</span>
                </Button>
              </PopoverTrigger>
            </ToolTip>
            <PopoverContent
              container={container}
              side="top"
              collisionPadding={8}
              className={`${popoverStyle} border-white/10 bg-neutral-900 text-white`}
            >
              <LightingControls
                lighting={lights.lighting}
                onSpotlightPositionChange={lights.updateSpotlightPosition}
                onSpotlightIntensityChange={lights.updateSpotlightIntensity}
                onSpotlightColorChange={lights.updateSpotlightColor}
                onAmbientIntensityChange={lights.updateAmbientIntensity}
                onReset={lights.resetLighting}
                portalContainer={container}
                variant="compact"
              />
            </PopoverContent>
          </Popover>
        )}

        <ToolTip label={t('screenshot')} container={container}>
          <Button variant="ghost" onClick={onScreenshot} aria-label={t('screenshot')} className={toolStyle}>
            <Camera />
            <span className="hidden md:inline">{t('screenshot')}</span>
          </Button>
        </ToolTip>
        {arSupported && onAR && (
          <ToolTip label={t('arPreview')} container={container}>
            <Button variant="ghost" onClick={onAR} disabled={arLoading} aria-label={t('arPreview')} className={toolStyle}>
              {arLoading ? <Loader2 className="animate-spin" /> : <Box />}
            </Button>
          </ToolTip>
        )}
        <ToolTip label={t('resetCamera')} container={container}>
          <Button variant="ghost" onClick={onReset} aria-label={t('resetCamera')} className={toolStyle}>
            <RotateCcw />
            <span className="hidden md:inline">{t('reset')}</span>
          </Button>
        </ToolTip>
        <ToolTip label={fullscreenLabel} container={container}>
          <Button variant="ghost" onClick={onFullscreen} aria-label={fullscreenLabel} className={toolStyle}>
            {isFullscreen ? <Minimize /> : <Maximize />}
          </Button>
        </ToolTip>
      </div>
    </TooltipProvider>
  );
}
